use std::time::Duration;

pub const APP_NAME: &str = "Postora";
pub const MAIN_WINDOW: &str = "main";
pub const DASHBOARD_HOST: &str = "localhost";
/// Used unless the PORT environment variable says otherwise, the same rule as the Node app's.
pub const DEFAULT_PORT: u16 = 7496;

/// Folder in the app's resources holding the Node app and its runtime (see scripts/stage-app.js).
pub const APP_DIR: &str = "app";
pub const NODE: &str = if cfg!(windows) { "node.exe" } else { "node" };
pub const ENTRY: &str = "start.js";
/// sociocon's own command line, run with the bundled Node.js because the PC may have no npx.
pub const SETUP_KEYS: [&str; 2] = ["node_modules/sociocon/dist/index.js", "setup"];
pub const SERVER_LOG: &str = "server.log";

pub const CONNECT_TIMEOUT: Duration = Duration::from_millis(300);
pub const STARTUP_PAUSE: Duration = Duration::from_millis(200);
/// About 20 seconds before the window opens anyway and shows what is wrong.
pub const STARTUP_TRIES: u32 = 100;

pub const MENU_OPEN: &str = "open";
pub const MENU_KEYS: &str = "keys";
pub const MENU_AUTOSTART: &str = "autostart";
pub const MENU_QUIT: &str = "quit";
pub const LABEL_OPEN: &str = "Open Postora";
pub const LABEL_KEYS: &str = "Set up app keys";
pub const LABEL_AUTOSTART: &str = "Start when I sign in";
pub const LABEL_QUIT: &str = "Quit (stops posting)";

pub const RUN_ERROR: &str = "error while running Postora";
pub const WINDOW_FAILED: &str = "could not open the window";
pub const SETUP_FAILED: &str = "could not open the app keys page";
