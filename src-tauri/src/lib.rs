//! The window, the tray icon and nothing else. Postora itself is the Node app shipped in the resources folder: it runs
//! here as a hidden child, and the window shows the dashboard it serves on loopback, the same one agents reach over MCP.
use std::error::Error;
use std::fs::File;
use std::net::{SocketAddr, TcpStream};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

use tauri::menu::{CheckMenuItem, Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt as _};
use tauri_plugin_opener::OpenerExt as _;

mod constants;
#[cfg(windows)]
mod job;

use constants::{
    APP_DIR, APP_NAME, CONNECT_TIMEOUT, DASHBOARD_HOST, DEFAULT_PORT, ENTRY, LABEL_AUTOSTART, LABEL_KEYS, LABEL_OPEN,
    LABEL_QUIT, MAIN_WINDOW, MENU_AUTOSTART, MENU_KEYS, MENU_OPEN, MENU_QUIT, NODE, RUN_ERROR, SERVER_LOG,
    SETUP_FAILED, SETUP_KEYS, STARTUP_PAUSE, STARTUP_TRIES, WINDOW_FAILED,
};

/// The Node app, when this process is the one that started it.
struct Server(Mutex<Option<Child>>);

fn port() -> u16 {
    std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(DEFAULT_PORT)
}

fn server_up() -> bool {
    TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port())), CONNECT_TIMEOUT).is_ok()
}

/// The bundled Node.js, ready to run something from the Node app's folder without a console window.
fn node(app: &AppHandle) -> Result<Command, Box<dyn Error>> {
    // Node cannot run from the `\\?\` form of a path that Windows APIs hand back
    let dir = dunce::simplified(&app.path().resource_dir()?).join(APP_DIR);
    let mut command = Command::new(dir.join(NODE));
    command.current_dir(&dir).stdin(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        use windows::Win32::System::Threading::CREATE_NO_WINDOW;
        command.creation_flags(CREATE_NO_WINDOW.0);
    }
    Ok(command)
}

fn start_server(app: &AppHandle) -> Result<Child, Box<dyn Error>> {
    let logs = app.path().app_log_dir()?;
    std::fs::create_dir_all(&logs)?;
    // there is no console to read, so what the Node app prints is kept where it can be found after a failure
    let log = File::create(logs.join(SERVER_LOG))?;
    let child = node(app)?
        .arg(ENTRY)
        // this app is the window, so the Node app must not open one of its own
        .env("POSTORA_NO_OPEN", "1")
        .stdout(log.try_clone()?)
        .stderr(log)
        .spawn()?;
    #[cfg(windows)]
    job::tie_to_this_process(&child);
    Ok(child)
}

/// Opens sociocon's page for pasting the Google and Meta app keys, in the person's browser.
fn setup_keys(app: &AppHandle) {
    let started = node(app)
        .and_then(|mut command| Ok(command.args(SETUP_KEYS).stdout(Stdio::null()).stderr(Stdio::null()).spawn()?));
    if let Err(e) = started {
        eprintln!("{SETUP_FAILED}: {e}");
    }
}

fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Anything that is not the dashboard (a link to a published post) belongs in the person's own browser.
fn open_outside(app: &AppHandle, url: &Url) {
    let _ = app.opener().open_url(url.as_str(), None::<&str>);
}

fn open_window(app: &AppHandle) -> tauri::Result<()> {
    let url = format!("http://{DASHBOARD_HOST}:{}", port()).parse().expect("a valid URL");
    let (from_link, from_popup) = (app.clone(), app.clone());
    WebviewWindowBuilder::new(app, MAIN_WINDOW, WebviewUrl::External(url))
        .title(APP_NAME)
        .inner_size(1280.0, 860.0)
        .min_inner_size(480.0, 560.0)
        // the page takes dropped videos itself
        .disable_drag_drop_handler()
        .on_navigation(move |url| {
            let dashboard = url.host_str() == Some(DASHBOARD_HOST);
            if !dashboard {
                open_outside(&from_link, url);
            }
            dashboard
        })
        .on_new_window(move |url, _| {
            open_outside(&from_popup, &url);
            NewWindowResponse::Deny
        })
        .build()?;
    Ok(())
}

fn tray(app: &AppHandle) -> tauri::Result<()> {
    let enabled = app.autolaunch().is_enabled().unwrap_or(false);
    let open = MenuItem::with_id(app, MENU_OPEN, LABEL_OPEN, true, None::<&str>)?;
    let keys = MenuItem::with_id(app, MENU_KEYS, LABEL_KEYS, true, None::<&str>)?;
    let autostart = CheckMenuItem::with_id(app, MENU_AUTOSTART, LABEL_AUTOSTART, true, enabled, None::<&str>)?;
    let quit = MenuItem::with_id(app, MENU_QUIT, LABEL_QUIT, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &keys, &autostart, &quit])?;
    let mut tray = TrayIconBuilder::new().tooltip(APP_NAME).menu(&menu).show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.on_menu_event(move |app, event| match event.id().as_ref() {
        MENU_OPEN => show(app),
        MENU_KEYS => setup_keys(app),
        MENU_AUTOSTART => {
            let launch = app.autolaunch();
            let _ = if launch.is_enabled().unwrap_or(false) { launch.disable() } else { launch.enable() };
            let _ = autostart.set_checked(launch.is_enabled().unwrap_or(false));
        }
        MENU_QUIT => app.exit(0),
        _ => {}
    })
    .on_tray_icon_event(|tray, event| {
        if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
            show(tray.app_handle());
        }
    })
    .build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // first, so a second launch only brings the window up: two Postoras must never work one queue
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_opener::init())
        .on_window_event(|window, event| {
            // closing the window must not stop the queue: Postora lives on in the tray until Quit
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            // in dev the Vite server from beforeDevCommand is Postora; otherwise start it, unless one already answers
            let child = if cfg!(debug_assertions) || server_up() { None } else { Some(start_server(&handle)?) };
            app.manage(Server(Mutex::new(child)));
            tray(&handle)?;
            std::thread::spawn(move || {
                for _ in 0..STARTUP_TRIES {
                    if server_up() {
                        break;
                    }
                    std::thread::sleep(STARTUP_PAUSE);
                }
                let app = handle.clone();
                let _ = handle.run_on_main_thread(move || {
                    if let Err(e) = open_window(&app) {
                        eprintln!("{WINDOW_FAILED}: {e}");
                    }
                });
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect(RUN_ERROR)
        .run(|app, event| {
            if let RunEvent::Exit = event {
                let child = app.state::<Server>().0.lock().ok().and_then(|mut server| server.take());
                if let Some(mut child) = child {
                    let _ = child.kill();
                }
            }
        });
}
