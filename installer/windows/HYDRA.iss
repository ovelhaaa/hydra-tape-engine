; Warehouse Plugins — HYDRA Magnetic Tape Echo (VST3) Windows x64 Installer
; Built with Inno Setup 6 (offline, zero telemetry, zero DRM, zero services).
;
; Version, identity, and staging directories are supplied from centralized
; `plugins/vst3/product.json` via `scripts/windows/build_installer_windows.ps1`.
;
; NOTE: This beta installer is currently UNSIGNED (no Authenticode certificate).
; Do NOT claim digital signing until a verified code-signing certificate is used.

#ifndef AppId
  #define AppId "{E4A1B3C2-7D8E-4F9A-B1C2-3D4E5F6A7B8C}"
#endif
#define AppIdSetup "{" + AppId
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
; Supports /DAppId={...} override strictly for isolated local test installers.
AppId={#AppIdSetup}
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

; User documentation, manual images, notices, manifest & checksums stored in HYDRA's dedicated support folder
; (never mixed into the VST3 bundle and never deleting the general Warehouse Plugins folder)
Source: "{#SourceStageDir}\README.txt"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\QUICK_START.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\USER_MANUAL.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\INSTALL.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\TROUBLESHOOTING.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\CHANGELOG.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\KNOWN_ISSUES.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\THIRD_PARTY_NOTICES.md"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\LICENSE_NOTICE.txt"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\BUILD_INFO.json"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\CHECKSUMS.sha256"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"; Flags: ignoreversion
Source: "{#SourceStageDir}\images\*"; DestDir: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}\images"; Flags: ignoreversion recursesubdirs createallsubdirs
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
Type: dirifempty; Name: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}\images"
Type: dirifempty; Name: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}\licenses"
Type: dirifempty; Name: "{param:SUPPORTDIR|{autopf}\{#AppPublisher}\{#ProductName}}"

[Code]
const
  HYDRA_PROC_CID = '5748504C485944524150524F43303330';
  HYDRA_CTRL_CID = '5748504C48594452414354524C303330';

var
  PreviousInstallPath: string;
  PreviousVersion: string;
  InstallTarget, BackupPath: string;
  BackupActive: Boolean;
  LegacyTarget, LegacyBackupPath: string;
  LegacyBackupActive: Boolean;
  InteractiveLegacyApproved: Boolean;

function ReadPreviousInstallInfo(): Boolean;
var
  UninstallKey: string;
begin
  Result := False;
  PreviousInstallPath := '';
  PreviousVersion := '';
  UninstallKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{#AppId}_is1';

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
  BackupActive := False;
  LegacyBackupActive := False;
  InteractiveLegacyApproved := False;
  Result := True;
end;

function EndsWithCI(const S, Suffix: string): Boolean;
var
  LS, LSuf: Integer;
begin
  LS := Length(S);
  LSuf := Length(Suffix);
  if LS < LSuf then
  begin
    Result := False;
    Exit;
  end;
  Result := Lowercase(Copy(S, LS - LSuf + 1, LSuf)) = Lowercase(Suffix);
end;

function HasReparsePoint(const Path: string): Boolean;
var
  Entry: TFindRec;
begin
  Result := False;
  if FindFirst(Path, Entry) then
  begin
    try
      Result := (Entry.Attributes and $400) <> 0;
    finally
      FindClose(Entry);
    end;
  end;
end;

function ModuleInfoMatchesOnlyHydraCids(const InfoStr: string): Boolean;
var
  UpperInfo, Rest, Token: string;
  P, ColonPos, QuoteStart, QuoteEnd: Integer;
  HasProc, HasCtrl: Boolean;
begin
  Result := False;
  UpperInfo := Uppercase(InfoStr);
  HasProc := False;
  HasCtrl := False;
  Rest := UpperInfo;

  while True do
  begin
    P := Pos('"CID"', Rest);
    if P = 0 then Break;
    Rest := Copy(Rest, P + 5, Length(Rest));
    ColonPos := Pos(':', Rest);
    if ColonPos = 0 then Exit;
    Rest := Copy(Rest, ColonPos + 1, Length(Rest));
    QuoteStart := Pos('"', Rest);
    if QuoteStart = 0 then Exit;
    Rest := Copy(Rest, QuoteStart + 1, Length(Rest));
    QuoteEnd := Pos('"', Rest);
    if QuoteEnd = 0 then Exit;
    Token := Copy(Rest, 1, QuoteEnd - 1);
    Rest := Copy(Rest, QuoteEnd + 1, Length(Rest));

    if Token = HYDRA_PROC_CID then
      HasProc := True
    else if Token = HYDRA_CTRL_CID then
      HasCtrl := True
    else
      Exit; // Foreign / non-HYDRA class ID found -> refuse
  end;

  Result := HasProc and HasCtrl;
end;

function IsAllowedHydraEntry(const RelPath: string; IsDir: Boolean): Boolean;
var
  LowRel: string;
begin
  LowRel := Lowercase(RelPath);
  if IsDir then
  begin
    Result :=
      (LowRel = 'contents') or
      (LowRel = 'contents\x86_64-win') or
      (LowRel = 'contents\resources') or
      (LowRel = 'contents\resources\fonts') or
      (LowRel = 'contents\resources\licenses') or
      (LowRel = 'contents\resources\snapshots');
    Exit;
  end;

  Result :=
    (LowRel = 'desktop.ini') or
    (LowRel = 'plugin.ico') or
    (LowRel = 'contents\moduleinfo.json') or
    (LowRel = 'contents\x86_64-win\' + Lowercase('{#BundleName}')) or
    (LowRel = 'contents\resources\moduleinfo.json') or
    ((Pos('contents\resources\fonts\', LowRel) = 1) and (EndsWithCI(LowRel, '.ttf') or EndsWithCI(LowRel, '.otf'))) or
    ((Pos('contents\resources\licenses\', LowRel) = 1) and EndsWithCI(LowRel, '.txt')) or
    ((Pos('contents\resources\snapshots\', LowRel) = 1) and EndsWithCI(LowRel, '.png'));
end;

function CheckBundleLayoutRecursive(const RootPath, RelPrefix: string; var FoundUnexpected, FoundSymlink: Boolean): Boolean;
var
  SearchDir, RelChild: string;
  Entry: TFindRec;
  IsDir: Boolean;
begin
  Result := True;
  if RelPrefix = '' then
    SearchDir := RootPath
  else
    SearchDir := RootPath + '\' + RelPrefix;

  if not FindFirst(SearchDir + '\*', Entry) then Exit;
  try
    repeat
      if (Entry.Name <> '.') and (Entry.Name <> '..') then
      begin
        if (Entry.Attributes and $400) <> 0 then
        begin
          FoundSymlink := True;
          Result := False;
          Exit;
        end;
        if RelPrefix = '' then
          RelChild := Entry.Name
        else
          RelChild := RelPrefix + '\' + Entry.Name;
        IsDir := (Entry.Attributes and $10) <> 0;
        if not IsAllowedHydraEntry(RelChild, IsDir) then
        begin
          FoundUnexpected := True;
          Result := False;
          Exit;
        end;
        if IsDir then
        begin
          if not CheckBundleLayoutRecursive(RootPath, RelChild, FoundUnexpected, FoundSymlink) then
          begin
            Result := False;
            Exit;
          end;
        end;
      end;
    until not FindNext(Entry);
  finally
    FindClose(Entry);
  end;
end;

// Returns one of: 'MISSING', 'SYMLINK', 'NOT_DIR', 'UNRECOGNIZED', 'AMBIGUOUS', 'VALID_HYDRA'
function ClassifyHydraBundle(const Path: string): string;
var
  Info: AnsiString;
  BinPath, InfoPath: string;
  BinSize: Int64;
  HasBin, HasValidInfo, FoundUnexpected, FoundSymlink: Boolean;
begin
  if (not DirExists(Path)) and (not FileExists(Path)) then
  begin
    if HasReparsePoint(Path) then
      Result := 'SYMLINK'
    else
      Result := 'MISSING';
    Exit;
  end;
  if HasReparsePoint(Path) then
  begin
    Result := 'SYMLINK';
    Exit;
  end;
  if not DirExists(Path) then
  begin
    Result := 'NOT_DIR';
    Exit;
  end;

  BinPath := Path + '\Contents\x86_64-win\{#BundleName}';
  InfoPath := Path + '\Contents\Resources\moduleinfo.json';
  HasBin := FileExists(BinPath) and FileSize64(BinPath, BinSize) and (BinSize > 0);
  HasValidInfo := False;
  if FileExists(InfoPath) and LoadStringFromFile(InfoPath, Info) then
  begin
    HasValidInfo := ModuleInfoMatchesOnlyHydraCids(String(Info));
  end;

  FoundUnexpected := False;
  FoundSymlink := False;
  CheckBundleLayoutRecursive(Path, '', FoundUnexpected, FoundSymlink);

  if FoundSymlink then
  begin
    Result := 'AMBIGUOUS';
    Exit;
  end;
  if HasBin and HasValidInfo and (not FoundUnexpected) then
  begin
    Result := 'VALID_HYDRA';
    Exit;
  end;
  if HasBin or HasValidInfo then
    Result := 'AMBIGUOUS'
  else
    Result := 'UNRECOGNIZED';
end;

function ResolveLegacyCandidate(const TargetDir: string): string;
var
  OverrideDir, DefaultLegacy: string;
begin
  Result := '';
  OverrideDir := RemoveBackslashUnlessRoot(Trim(ExpandConstant('{param:LEGACYDIR|}')));
  if OverrideDir <> '' then
  begin
    if Lowercase(OverrideDir) <> Lowercase(TargetDir) then
      Result := OverrideDir;
    Exit;
  end;

  DefaultLegacy := RemoveBackslashUnlessRoot(ExpandConstant('{commoncf64}\VST3\{#BundleName}'));
  if Lowercase(DefaultLegacy) <> Lowercase(TargetDir) then
    Result := DefaultLegacy;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  TargetDir, BaseName, LegPath, LegClass: string;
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

  if (CurPageID = wpReady) and (not WizardSilent) then
  begin
    TargetDir := RemoveBackslashUnlessRoot(Trim(WizardDirValue));
    LegPath := ResolveLegacyCandidate(TargetDir);
    if LegPath <> '' then
    begin
      LegClass := ClassifyHydraBundle(LegPath);
      if LegClass = 'VALID_HYDRA' then
      begin
        if MsgBox(
          'A previous alpha installation of HYDRA was detected at:' + #13#10 +
          '  ' + LegPath + #13#10#13#10 +
          'Keeping both copies would expose duplicate HYDRA plugin IDs to your DAW.' + #13#10 +
          'Would you like Setup to safely migrate and remove the legacy alpha copy after the new version is verified?' + #13#10#13#10 +
          '(Your user presets and preferences will be preserved. Select No to cancel and remove it manually.)',
          mbConfirmation, MB_YESNO) = IDYES then
        begin
          InteractiveLegacyApproved := True;
        end else
        begin
          Result := False;
          Exit;
        end;
      end else if LegClass <> 'MISSING' then
      begin
        MsgBox(
          'An unrecognized or ambiguous folder exists at the legacy HYDRA alpha location (' + LegClass + '):' + #13#10 +
          '  ' + LegPath + #13#10#13#10 +
          'Setup will NOT delete unrecognized folders or unknown files automatically.' + #13#10 +
          'Please inspect and move or remove that folder manually before installing to avoid duplicate plugin scans.',
          mbError, MB_OK);
        Result := False;
        Exit;
      end;
    end;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  TargetClass, LegClass, MigrateFlag: string;
begin
  if CurStep = ssInstall then
  begin
    InstallTarget := RemoveBackslashUnlessRoot(ExpandConstant('{app}'));
    BackupPath := InstallTarget + '.upgrade-backup';

    if (Lowercase(ExtractFileName(InstallTarget)) <> Lowercase('{#BundleName}')) or
       DirExists(BackupPath) or FileExists(BackupPath) or HasReparsePoint(BackupPath) then
      RaiseException('Unsafe destination or pre-existing upgrade backup. Inspect and resolve manually: ' + InstallTarget);

    TargetClass := ClassifyHydraBundle(InstallTarget);
    if (TargetClass <> 'MISSING') and (TargetClass <> 'VALID_HYDRA') then
      RaiseException('Unrecognized or ambiguous HYDRA installation (' + TargetClass + '). Move it aside manually to preserve unknown files: ' + InstallTarget);

    // Check legacy alpha location (e.g. C:\Program Files\Common Files\VST3\HYDRA.vst3)
    LegacyTarget := ResolveLegacyCandidate(InstallTarget);
    if LegacyTarget <> '' then
    begin
      LegClass := ClassifyHydraBundle(LegacyTarget);
      if LegClass = 'VALID_HYDRA' then
      begin
        MigrateFlag := Trim(ExpandConstant('{param:MIGRATELEGACY|0}'));
        if (MigrateFlag <> '1') and (not InteractiveLegacyApproved) then
        begin
          RaiseException(
            'Verified legacy alpha HYDRA installation detected at ' + LegacyTarget +
            '. To avoid duplicate FUIDs in DAW scans, re-run interactively to confirm migration, ' +
            'pass /MIGRATELEGACY=1 in silent mode, or remove the legacy copy manually first.');
        end;
        LegacyBackupPath := LegacyTarget + '.legacy-backup';
        if DirExists(LegacyBackupPath) or FileExists(LegacyBackupPath) or HasReparsePoint(LegacyBackupPath) then
          RaiseException('Pre-existing legacy migration backup found; resolve manually: ' + LegacyBackupPath);
        if not RenameFile(LegacyTarget, LegacyBackupPath) then
          RaiseException('Cannot move legacy HYDRA alpha bundle aside for migration. Close your DAW and try again: ' + LegacyTarget);
        LegacyBackupActive := True;
        Log('Backed up verified legacy alpha HYDRA bundle to ' + LegacyBackupPath);
      end else if LegClass <> 'MISSING' then
      begin
        RaiseException(
          'Unrecognized or ambiguous folder at legacy alpha location (' + LegClass + '): ' + LegacyTarget +
          '. Setup refuses to remove unrecognized folders automatically. Move it aside manually before installing.');
      end;
    end;

    if TargetClass = 'VALID_HYDRA' then
    begin
      if not RenameFile(InstallTarget, BackupPath) then
        RaiseException('Cannot back up existing HYDRA bundle. Close your DAW and try again.');
      BackupActive := True;
    end;
  end;

  if CurStep = ssDone then
  begin
    if BackupActive then
    begin
      BackupActive := False;
      if (ClassifyHydraBundle(InstallTarget) = 'VALID_HYDRA') and (ClassifyHydraBundle(BackupPath) = 'VALID_HYDRA') then
      begin
        if not DelTree(BackupPath, True, True, True) then
          Log('Backup retained at ' + BackupPath);
      end;
    end;

    if LegacyBackupActive then
    begin
      if ClassifyHydraBundle(InstallTarget) = 'VALID_HYDRA' then
      begin
        LegacyBackupActive := False;
        if ClassifyHydraBundle(LegacyBackupPath) = 'VALID_HYDRA' then
        begin
          if DelTree(LegacyBackupPath, True, True, True) then
            Log('Migrated and removed legacy alpha HYDRA bundle: ' + LegacyTarget)
          else
            Log('Legacy backup retained at ' + LegacyBackupPath);
        end;
      end;
    end;
  end;
end;

procedure DeinitializeSetup();
begin
  // Inno has rolled back its managed files. Restore previous active bundle and/or legacy alpha bundle.
  if BackupActive then
  begin
    if DirExists(InstallTarget) then
    begin
      if not RemoveDir(InstallTarget) then
        if not RenameFile(InstallTarget, InstallTarget + '.incomplete') then
        begin
          Log('Cannot clear target. Recover HYDRA from ' + BackupPath);
          { Continue to the independent legacy rollback even if this target is blocked. }
        end;
    end;
    if not RenameFile(BackupPath, InstallTarget) then
      Log('Recover HYDRA from ' + BackupPath)
    else
      Log('Restored previous HYDRA bundle');
  end;

  if LegacyBackupActive then
  begin
    if (not DirExists(LegacyTarget)) and (not FileExists(LegacyTarget)) then
    begin
      if RenameFile(LegacyBackupPath, LegacyTarget) then
        Log('Restored legacy alpha HYDRA bundle after failed installation')
      else
        Log('Recover legacy alpha HYDRA bundle from ' + LegacyBackupPath);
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
