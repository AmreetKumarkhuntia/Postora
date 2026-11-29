; Compiled by scripts/build-installer.js, which stages the app in dist\app and passes /DAppVersion.
#ifndef AppVersion
  #error Run "npm run installer" instead of compiling this file directly.
#endif

[Setup]
AppId={{D9506C1F-D780-44B4-AB7E-3B179CB078C9}
AppName=Postora
AppVersion={#AppVersion}
AppPublisher=Postora
AppPublisherURL=https://github.com/AmreetKumarkhuntia/Postora
DefaultDirName={localappdata}\Programs\Postora
DefaultGroupName=Postora
DisableProgramGroupPage=yes
; Per user and without admin rights: Postora's logins live in this user's Credential Manager.
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=Postora-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
UninstallDisplayName=Postora

[Tasks]
Name: "startup"; Description: "Start Postora when I sign in to Windows"
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Files]
Source: "..\dist\app\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{group}\Postora"; Filename: "{app}\node.exe"; Parameters: "start.js"; WorkingDir: "{app}"; Flags: runminimized
; Machines without Node.js have no npx, so the keys page is started with the bundled runtime.
Name: "{group}\Set up app keys"; Filename: "{app}\node.exe"; Parameters: "node_modules\sociocon\dist\index.js setup"; WorkingDir: "{app}"
Name: "{userdesktop}\Postora"; Filename: "{app}\node.exe"; Parameters: "start.js"; WorkingDir: "{app}"; Flags: runminimized; Tasks: desktopicon
Name: "{userstartup}\Postora"; Filename: "{app}\node.exe"; Parameters: "start.js"; WorkingDir: "{app}"; Flags: runminimized; Tasks: startup

[Run]
Filename: "{app}\node.exe"; Parameters: "start.js"; WorkingDir: "{app}"; Description: "Start Postora now"; Flags: postinstall nowait skipifsilent runminimized

[Code]
// A running Postora keeps node.exe locked. Only the bundled runtime is stopped, never another Node.js on this PC.
procedure StopPostora;
var
  Exe: String;
  ResultCode: Integer;
begin
  Exe := ExpandConstant('{app}\node.exe');
  StringChangeEx(Exe, '''', '''''', True);
  Exec('powershell.exe',
    '-NoProfile -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq ''' + Exe + ''' } | Stop-Process -Force"',
    '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  StopPostora;
  Result := '';
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
    StopPostora;
end;
