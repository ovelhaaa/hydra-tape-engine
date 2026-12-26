; Warehouse Plugins — HYDRA Magnetic Tape Echo (VST3) Windows x64 Installer
; Built with Inno Setup 6 (offline, zero telemetry, zero DRM, zero services).
;
; Version, identity, and staging directories are supplied from centralized
; `plugins/vst3/product.json` via `scripts/windows/build_installer_windows.ps1`.
;
; NOTE: This beta installer is currently UNSIGNED (no Authenticode certificate).
; Do NOT claim digital signing until a verified code-signing certificate is used.

#ifndef AppName
  #define AppName "Warehouse Plugins HYDRA"
#endif
#ifndef ProductName
  #define ProductName "HYDRA"
#endif
#ifndef AppPublisher
  #define AppPublisher "Warehouse Plugins"
#endif
#ifndef AppVersion
  #define AppVersion "0.3.0-beta.1"
#endif
#ifndef AppVersionNumeric
  #define AppVersionNumeric "0.3.0.1"
#endif
#ifndef AppURL
  #define AppURL "https://github.com/ovelhaaa/hydra-tape-engine"
#endif
#ifndef BundleName
  #define BundleName "HYDRA.vst3"
#endif
#ifndef SourceStageDir
  #define SourceStageDir "..\..\build-vst3-win\package_stage_vst3"
#endif
#ifndef OutputDir
  #define OutputDir "..\..\artifacts\windows-vst3"
#endif
#ifndef OutputBaseFilename
  #define OutputBaseFilename "Warehouse-HYDRA-0.3.0-beta.1-Windows-x64-Setup"
#endif

[Setup]
; Stable GUID AppId so Inno Setup detects prior HYDRA installs and upgrades cleanly.
AppId={{E4A1B3C2-7D8E-4F9A-B1C2-3D4E5F6A7B8C}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}/issues
AppUpdatesURL={#AppURL}
VersionInfoVersion={#AppVersionNumeric}
VersionInfoTextVersion={#AppVersion}
VersionInfoProductName={#ProductName}
VersionInfoProductVersion={#AppVersionNumeric}
VersionInfoProductTextVersion={#AppVersion}
VersionInfoCompany={#AppPublisher}
VersionInfoDescription={#AppName} Magnetic Tape Echo (VST3) Setup

; Strictly 64-bit Windows x64
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

; Standard VST3 installation path:
;   C:\Program Files\Common Files\VST3\Warehouse Plugins\HYDRA.vst3
DefaultDirName={commoncf64}\VST3\{#AppPublisher}\{#BundleName}
UsePreviousAppDir=yes
DisableDirPage=no
DirExistsWarning=no
DisableProgramGroupPage=yes
DisableReadyPage=no
AllowNoIcons=yes

; Keep uninstaller files & release docs OUTSIDE the HYDRA.vst3 bundle so the
; VST3 bundle retains the strict official Steinberg directory structure.
; Supports optional `/SUPPORTDIR=<path>` for isolated CI testing.
UninstallFilesDir={param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}
UninstallDisplayName={#AppName} ({#AppVersion})
CreateUninstallRegKey=yes

; System-wide install by default; allows non-admin /CURRENTUSER override for isolated testing.
PrivilegesRequired=admin
PrivilegesRequiredOverridesAllowed=commandline dialog

; Clean, modern Warehouse wizard aesthetic (offline, zero extra components)
WizardStyle=modern
WizardSizePercent=105
Compression=lzma2/ultra64
SolidCompression=yes
OutputDir={#OutputDir}
OutputBaseFilename={#OutputBaseFilename}
InfoBeforeFile={#SourceStageDir}\README.txt
CloseApplications=yes
RestartApplications=no
ChangesAssociations=no
ChangesEnvironment=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Messages]
WelcomeLabel1=Welcome to {#AppName} Setup
WelcomeLabel2=This installer will install {#AppName} ({#AppVersion}) VST3 plugin on your computer.%n%nDefault VST3 destination:%n  C:\Program Files\Common Files\VST3\{#AppPublisher}\{#BundleName}%n%nYour existing user presets, preferences, and other {#AppPublisher} plugins will be preserved.
FinishedHeadingLabel={#AppName} Installed
FinishedLabel=Setup has finished installing {#AppName} ({#AppVersion}).%n%nRescan VST3 plugins in your DAW (REAPER, Ableton Live, Cubase, FL Studio, Studio One, Bitwig Studio) and insert HYDRA on a stereo track.

[Files]
; Complete HYDRA.vst3 bundle (binary, bundled OFL fonts, and bundle licenses)
Source: "{#SourceStageDir}\{#BundleName}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

; User documentation, notices, manifest & checksums stored in HYDRA's dedicated support folder
; (never mixed into the VST3 bundle and never deleting the general Warehouse Plugins folder)
Source: "{#SourceStageDir}\README.txt"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\QUICK_START.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\INSTALL.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\CHANGELOG.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\KNOWN_ISSUES.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\THIRD_PARTY_NOTICES.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\LICENSE_NOTICE.txt"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\BUILD_INFO.json"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\CHECKSUMS.sha256"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\licenses\*"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}\licenses"; Flags: ignoreversion recursesubdirs createallsubdirs

[UninstallDelete]
; Remove ONLY files/directories strictly belonging to HYDRA's installation.
; NEVER recursively delete {commoncf64}\VST3\Warehouse Plugins or %APPDATA%\Warehouse Plugins\HYDRA!
Type: dirifempty; Name: "{app}\Contents\Resources\Fonts"
Type: dirifempty; Name: "{app}\Contents\Resources\licenses"
Type: dirifempty; Name: "{app}\Contents\Resources"
Type: dirifempty; Name: "{app}\Contents\x86_64-win"
Type: dirifempty; Name: "{app}\Contents"
Type: dirifempty; Name: "{app}"
Type: dirifempty; Name: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}\licenses"
Type: dirifempty; Name: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"

[Code]
var
  PreviousInstallPath: string;
  PreviousVersion: string;

function ReadPreviousInstallInfo(): Boolean;
var
  UninstallKey: string;
begin
  Result := False;
  PreviousInstallPath := '';
  PreviousVersion := '';
  UninstallKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{E4A1B3C2-7D8E-4F9A-B1C2-3D4E5F6A7B8C}_is1';

  if RegQueryStringValue(HKLM64, UninstallKey, 'InstallLocation', PreviousInstallPath) then
  begin
    RegQueryStringValue(HKLM64, UninstallKey, 'DisplayVersion', PreviousVersion);
    Result := True;
    Exit;
  end;

  if RegQueryStringValue(HKCU, UninstallKey, 'InstallLocation', PreviousInstallPath) then
  begin
    RegQueryStringValue(HKCU, UninstallKey, 'DisplayVersion', PreviousVersion);
    Result := True;
    Exit;
  end;
end;

function InitializeSetup(): Boolean;
begin
  ReadPreviousInstallInfo();
  Result := True;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  TargetDir: string;
  BaseName: string;
begin
  Result := True;
  if CurPageID = wpSelectDir then
  begin
    TargetDir := RemoveBackslashUnlessRoot(Trim(WizardDirValue));
    BaseName := Lowercase(ExtractFileName(TargetDir));
    if BaseName <> Lowercase('{#BundleName}') then
    begin
      if not WizardSilent then
      begin
        MsgBox(
          'The destination folder must end with "{#BundleName}" (for example: ' +
          'C:\Program Files\Common Files\VST3\{#AppPublisher}\{#BundleName}).' + #13#10 +
          'Please select a valid HYDRA.vst3 target path.',
          mbError, MB_OK);
      end;
      Result := False;
      Exit;
    end;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  TargetBundle: string;
begin
  if CurStep = ssInstall then
  begin
    TargetBundle := RemoveBackslashUnlessRoot(ExpandConstant('{app}'));
    // On upgrade or reinstall, remove ONLY the previous HYDRA.vst3 bundle contents
    // before copying the new version so obsolete files are never left behind.
    // Never touch the parent Warehouse Plugins folder or %APPDATA%.
    if (Lowercase(ExtractFileName(TargetBundle)) = Lowercase('{#BundleName}')) and DirExists(TargetBundle) then
    begin
      if not DelTree(TargetBundle, True, True, True) then
      begin
        if not WizardSilent then
        begin
          MsgBox(
            'Could not replace the existing HYDRA.vst3 installation at:' + #13#10 +
            TargetBundle + #13#10#13#10 +
            'Please close any DAW or audio host currently using HYDRA and try again.',
            mbError, MB_OK);
        end;
        RaiseException('Unable to replace locked HYDRA.vst3 bundle at ' + TargetBundle);
      end;
    end;
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    if not UninstallSilent then
    begin
      MsgBox(
        '{#AppName} has been uninstalled.' + #13#10#13#10 +
        'Your user presets and preferences in:' + #13#10 +
        '  %APPDATA%\{#AppPublisher}\{#ProductName}' + #13#10 +
        'and any other {#AppPublisher} plugins were preserved.',
        mbInformation, MB_OK);
    end;
  end;
end;
