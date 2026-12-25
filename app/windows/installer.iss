; Per-user installer. No administrator approval, so another account on this PC
; is never affected. scripts/build-installer.ps1 passes the paths and version.
#ifndef Trial
  #define AppName "Family Calendar"
  #define Id "{{7B1D3E52-6C0F-4C1E-9B7A-52E0C6B5F6A1}"
#else
  ; Tests install under another name, leaving the real app and shortcuts alone.
  #define AppName "Family Calendar Trial"
  #define Id "{{E2A6F1C4-1D3B-4B6E-8E55-0F7C9A3D2B48}"
#endif
#define Exe "Family Calendar.exe"

[Setup]
AppId={#Id}
AppName={#AppName}
AppVersion={#Version}
AppVerName={#AppName} {#Version}
VersionInfoVersion={#FileVersion}
AppPublisher=Family Calendar
AppPublisherURL=https://github.com/malacon/family-calendar
DefaultDirName={localappdata}\Programs\{#AppName}
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; Windows 10 version 1903, the first with .NET Framework 4.8 built in.
MinVersion=10.0.18362
OutputDir={#OutDir}
OutputBaseFilename={#OutName}
SetupIconFile=FamilyCalendar.ico
UninstallDisplayIcon={app}\{#Exe}
UninstallDisplayName={#AppName}
WizardStyle=modern
Compression=lzma2/ultra64
LZMANumFastBytes=273
SolidCompression=yes
; Setup closes the display itself, so an open draft still gets its prompt.
CloseApplications=no
#ifdef Sign
SignTool=signer
SignedUninstaller=yes
#endif
RestartApplications=no

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"

[Tasks]
; An update keeps whatever the household has chosen in Settings since.
Name: "dedicated"; Description: "Make this PC a family calendar. It opens full screen when you sign in, reopens after a crash and stays on while plugged in, even if someone presses the power button or closes the lid. You can undo this in Settings."; GroupDescription: "How will you use this PC?"; Flags: exclusive; Check: FirstInstall
Name: "regular"; Description: "Just install the app. Leave Windows settings as they are."; GroupDescription: "How will you use this PC?"; Flags: exclusive unchecked; Check: FirstInstall

[Files]
; Keep the executable last, so an interrupted update leaves the previous one.
Source: "{#Source}\*"; DestDir: "{app}"; Excludes: "{#Exe}"; Flags: ignoreversion recursesubdirs
Source: "{#Program}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userdesktop}\{#AppName}"; Filename: "{app}\{#Exe}"; WorkingDir: "{app}"
Name: "{userprograms}\{#AppName}"; Filename: "{app}\{#Exe}"; WorkingDir: "{app}"

[Run]
Filename: "{app}\{#Exe}"; Parameters: "--dedicated on"; Tasks: dedicated; StatusMsg: "Setting up this PC as a family calendar..."
Filename: "{app}\{#Exe}"; Parameters: "--setup"; Description: "Open Family Calendar"; Flags: postinstall nowait skipifsilent

[UninstallRun]
; Restore the Windows settings before the program that knows them is removed.
Filename: "{app}\{#Exe}"; Parameters: "--dedicated off"; RunOnceId: "RestoreWindows"

[Code]
const
  RuntimeKey = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  RuntimeUrl = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703';

var
  Updating, Closed: Boolean;

function FirstInstall: Boolean;
begin
  Result := not Updating;
end;

function InitializeSetup: Boolean;
begin
  Updating := RegKeyExists(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\' + ExpandConstant('{#Id}_is1'));
  Result := IsDotNetInstalled(net48, 0);
  if not Result then
    SuppressibleMsgBox('Family Calendar needs .NET Framework 4.8. Install the latest Windows updates, then run this setup again.', mbCriticalError, MB_OK, IDOK);
end;

{ https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution }
function HasRuntime: Boolean;
var
  Found: String;
begin
  Result := (RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\' + RuntimeKey, 'pv', Found) or
    RegQueryStringValue(HKCU, 'Software\' + RuntimeKey, 'pv', Found)) and
    (Found <> '') and (Found <> '0.0.0.0');
end;

function CloseDisplay(const FileName: String): Boolean;
var
  Code: Integer;
begin
  Result := Exec(FileName, '--close "' + ExpandConstant('{app}') + '"', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Result := '';
  if DirExists(ExpandConstant('{app}')) then begin
    { Older versions cannot close themselves. The new program closes them. }
    ExtractTemporaryFile('{#Exe}');
    if not CloseDisplay(ExpandConstant('{tmp}\{#Exe}')) then begin
      Result := 'Family Calendar is still open. Finish or discard your edit, close it, and then try again.';
      exit;
    end;
    Closed := True;
  end;
  if not HasRuntime then
    try
      DownloadTemporaryFile(RuntimeUrl, 'MicrosoftEdgeWebview2Setup.exe', '', nil);
      if not Exec(ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe'), '/silent /install', '', SW_HIDE, ewWaitUntilTerminated, Code) or not HasRuntime then
        Result := 'Windows could not install Microsoft Edge WebView2. Check the internet connection and try again.';
    except
      Result := 'Could not download Microsoft Edge WebView2. Check the internet connection and try again.';
    end;
end;

{ The display started this update itself, with nobody there to open it again.
  Reopen it after a failed update too. The previous program is still in place. }
procedure DeinitializeSetup;
var
  Code: Integer;
begin
  if Closed and (ExpandConstant('{param:REOPEN|0}') = '1') then
    Exec(ExpandConstant('{app}\{#Exe}'), '', ExpandConstant('{app}'), SW_SHOWNORMAL, ewNoWait, Code);
end;

function InitializeUninstall: Boolean;
begin
  Result := CloseDisplay(ExpandConstant('{app}\{#Exe}'));
  if not Result then
    SuppressibleMsgBox('Family Calendar is still open. Close it, then uninstall again.', mbError, MB_OK, IDOK);
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
begin
  if Step = usPostUninstall then
    SuppressibleMsgBox('Your household is still saved on this PC. To erase it, delete the "Family Calendar" folder in ' +
      ExpandConstant('{localappdata}') + '.', mbInformation, MB_OK, IDOK);
end;
