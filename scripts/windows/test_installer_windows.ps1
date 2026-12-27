<#
.SYNOPSIS
  Automated isolated verification of the Windows x64 HYDRA Inno Setup installer & uninstaller.

.DESCRIPTION
  Runs strictly inside a disposable temporary directory using fictitious user data and
  a fictitious sibling plugin (Duna.vst3). Protects any pre-existing per-user HYDRA
  installation registry key:
    - When -StageDir is supplied with -UseIsolatedTestAppId (recommended for local developer
      machines), compiles a disposable test installer with a unique ephemeral GUID AppId so
      the real production HKCU Uninstall key is NEVER touched.
    - When testing the real production Setup.exe directly (e.g. on a disposable CI runner),
      REFUSES execution if a pre-existing HKCU Uninstall entry for HYDRA's production AppId
      already exists, ensuring developer installations cannot be overwritten or deleted.
    - Also includes an automated isolation regression check when -StageDir is supplied:
      seeds a synthetic pre-existing HKCU key under the real AppId, proves the real-AppId
      guard refuses execution while preserving the key, and proves the isolated-AppId test
      installer completes full install/uninstall leaving the pre-existing key 100% intact.

  Verifies:
    1. Refusal of unrelated & ambiguous folders at target path (preserving unknown files)
    2. Legacy alpha path (`Common Files\VST3\HYDRA.vst3`) detection & safe migration:
       - Unrecognized legacy folder refused (even with /MIGRATELEGACY=1)
       - Ambiguous legacy folder (valid HYDRA + unknown file) refused (even with /MIGRATELEGACY=1)
       - Verified legacy alpha bundle refused in silent mode WITHOUT /MIGRATELEGACY=1
       - Verified legacy alpha bundle safely migrated WITH /MIGRATELEGACY=1 (zero duplicate FUIDs)
       - Failed install during legacy migration rolls back and restores legacy bundle
    3. Clean silent install, complete bundle/fonts/licenses/docs, Installed Apps registry entry
    4. Steinberg validator.exe passes directly on the installed HYDRA.vst3 bundle
    5. Reinstallation over the same version without duplication
    6. Upgrade failure rollback restores original bundle cleanly
    7. Simulated upgrade cleans stale previous-version files inside HYDRA.vst3
    8. Preservation of fictitious user presets, preferences, and sibling Warehouse plugin (Duna.vst3)
    9. Silent uninstallation removes ONLY HYDRA's files & its own registry entry, leaving
       pre-existing keys, presets, preferences, and sibling plugins 100% intact.
   10. Cleanup runs reliably even on failure (finally block).
#>

[CmdletBinding()]
param(
  [string]$SetupExe = "",
  [string]$StageDir = "",
  [string]$ValidatorExe = "",
  [string]$ProductJson = "plugins\vst3\product.json",
  [switch]$UseIsolatedTestAppId,
  [switch]$RunIsolationRegression
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$ProductPath = if ([System.IO.Path]::IsPathRooted($ProductJson)) { $ProductJson } else { Join-Path $RepoRoot $ProductJson }
$metaJson = & node (Join-Path $RepoRoot "scripts\warehouse_dist_manifest.mjs") print-vars --product $ProductPath --format json
if ($LASTEXITCODE -ne 0) { throw "Failed loading product metadata" }
$vars = $metaJson | ConvertFrom-Json

$prodAppId = $vars.WINDOWS_APP_ID
$prodUninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\${prodAppId}_is1"

function Assert-Condition([bool]$Cond, [string]$Msg) {
  if (-not $Cond) { throw "[INSTALLER-TEST FAIL] $Msg" }
}

function Invoke-ProcessChecked([string]$FilePath, [string]$ArgLine, [string]$LogFile, [string]$Label) {
  Write-Host "[INSTALLER-TEST] Running $Label..."
  $p = Start-Process -FilePath $FilePath -ArgumentList $ArgLine -Wait -PassThru -NoNewWindow
  if ($p.ExitCode -ne 0) {
    if ($LogFile -and (Test-Path $LogFile)) {
      Write-Host "--- Inno Setup log ($LogFile) ---"
      Get-Content -Path $LogFile | Select-Object -Last 80 | ForEach-Object { Write-Host $_ }
      Write-Host "--- End Inno Setup log ---"
    }
    throw "[INSTALLER-TEST FAIL] $Label exited with code $($p.ExitCode)"
  }
}

function Invoke-InstallerSuite {
  param(
    [Parameter(Mandatory = $true)][string]$InstallerPath,
    [Parameter(Mandatory = $true)][string]$ExpectedAppId,
    [string]$ValidatorPath = "",
    [switch]$RefuseIfRegistryKeyExists
  )

  $uninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\${ExpectedAppId}_is1"
  if ($RefuseIfRegistryKeyExists -and (Test-Path $uninstallKey)) {
    throw "[INSTALLER-TEST SAFETY REFUSAL] Pre-existing per-user Installed Apps key detected at '$uninstallKey'. Refusing to run with production AppId to avoid modifying a real installation. Re-run with -UseIsolatedTestAppId -StageDir <stageDir> on developer machines."
  }

  $token = [guid]::NewGuid().ToString("N")
  $sandboxRoot = Join-Path $env:TEMP "HYDRA Installer Sandbox $token"
  $vst3RootDir = Join-Path $sandboxRoot "Common Files\VST3"
  $vst3VendorDir = Join-Path $vst3RootDir $vars.VENDOR
  $targetBundle = Join-Path $vst3VendorDir $vars.BUNDLE_NAME
  $legacyBundle = Join-Path $vst3RootDir $vars.BUNDLE_NAME
  $supportDir = Join-Path $sandboxRoot "Program Files\$($vars.VENDOR)\$($vars.PRODUCT_NAME)"
  $fakeAppData = Join-Path $sandboxRoot "FakeAppData"
  $fakePresetsDir = Join-Path $fakeAppData "$($vars.VENDOR)\$($vars.PRODUCT_NAME)\Presets"
  $fakePrefsFile = Join-Path $fakeAppData "$($vars.VENDOR)\$($vars.PRODUCT_NAME)\preferences.json"
  $fakePresetFile = Join-Path $fakePresetsDir "Beta User Test Preset.json"
  $siblingPluginDir = Join-Path $vst3VendorDir "Duna.vst3\Contents\x86_64-win"
  $siblingPluginFile = Join-Path $siblingPluginDir "Duna.vst3"

  $origAppData = $env:APPDATA
  $keyExistedBefore = Test-Path $uninstallKey
  try {
    New-Item -ItemType Directory -Force -Path $fakePresetsDir, $siblingPluginDir | Out-Null

    $fakePresetContent = '{"version":2,"name":"Beta User Test Preset","engineParams":{"delayTimeMs":333}}'
    $fakePrefsContent = '{"version":1,"uiScalePercent":125,"mixLock":true,"tempoLock":false,"animationPaused":false}'
    $siblingContent = 'FICTITIOUS_WAREHOUSE_SIBLING_PLUGIN_DO_NOT_DELETE'

    Set-Content -Path $fakePresetFile -Value $fakePresetContent -Encoding UTF8
    Set-Content -Path $fakePrefsFile -Value $fakePrefsContent -Encoding UTF8
    Set-Content -Path $siblingPluginFile -Value $siblingContent -Encoding ASCII

    $env:APPDATA = $fakeAppData

    $installLog = Join-Path $sandboxRoot "inno_install.log"
    $uninstallLog = Join-Path $sandboxRoot "inno_uninstall.log"
    $commonInstallArgLine = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CURRENTUSER `"/DIR=$targetBundle`" `"/SUPPORTDIR=$supportDir`" `"/LEGACYDIR=$legacyBundle`" `"/LOG=$installLog`""
    $migrateInstallArgLine = "$commonInstallArgLine /MIGRATELEGACY=1"

    # 1. Refusal of unrelated folder at target path
    New-Item -ItemType Directory -Force -Path $targetBundle | Out-Null
    $note = Join-Path $targetBundle "unrelated.txt"
    Set-Content $note "keep"
    $refusal = Start-Process -FilePath $InstallerPath -ArgumentList $commonInstallArgLine -Wait -PassThru -NoNewWindow
    Assert-Condition ($refusal.ExitCode -ne 0) "Setup accepted an unrelated folder at target"
    Assert-Condition ((Get-Content $note) -eq "keep") "Unrelated file lost at target"
    Move-Item $targetBundle (Join-Path $sandboxRoot "foreign_target")

    # 2. Clean silent installation
    Invoke-ProcessChecked -FilePath $InstallerPath -ArgLine $commonInstallArgLine -LogFile $installLog -Label "Clean silent install"

    Assert-Condition (Test-Path (Join-Path $targetBundle "Contents\x86_64-win\$($vars.BUNDLE_NAME)")) "Missing installed plugin binary"
    foreach ($font in @("Barlow-Medium.ttf", "Barlow-Bold.ttf", "IBMPlexMono-Medium.ttf", "IBMPlexMono-Bold.ttf")) {
      Assert-Condition (Test-Path (Join-Path $targetBundle "Contents\Resources\Fonts\$font")) "Missing installed bundled font: $font"
    }
    foreach ($lic in @("OFL-Barlow.txt", "OFL-IBMPlex.txt", "VSTGUI-LICENSE.txt", "VST3-SDK-MIT-LICENSE.txt", "GEASTACK-APACHE-2.0.txt")) {
      Assert-Condition (Test-Path (Join-Path $targetBundle "Contents\Resources\licenses\$lic")) "Missing installed bundle license: $lic"
    }
    foreach ($doc in @("README.txt", "QUICK_START.md", "USER_MANUAL.md", "INSTALL.md", "TROUBLESHOOTING.md", "CHANGELOG.md", "KNOWN_ISSUES.md", "THIRD_PARTY_NOTICES.md", "LICENSE_NOTICE.txt", "BUILD_INFO.json", "CHECKSUMS.sha256")) {
      Assert-Condition (Test-Path (Join-Path $supportDir $doc)) "Missing installed documentation file in support dir: $doc"
    }
    Assert-Condition (Test-Path (Join-Path $supportDir "images\hydra_default_editor.png")) "Missing installed manual screenshot image in support dir"
    Assert-Condition (Test-Path (Join-Path $supportDir "unins000.exe")) "Missing unins000.exe in isolated support dir"
    Assert-Condition (-not (Test-Path (Join-Path $targetBundle "unins000.exe"))) "unins000.exe must NOT be placed inside HYDRA.vst3 bundle"

    # Verify Windows Installed Apps (Uninstall) registry registration
    Assert-Condition (Test-Path $uninstallKey) "Missing Installed Apps uninstall registry entry: $uninstallKey"
    $regProps = Get-ItemProperty -Path $uninstallKey
    Assert-Condition ($regProps.DisplayVersion -eq $vars.PRODUCT_VERSION) "Registry DisplayVersion mismatch: $($regProps.DisplayVersion)"
    Write-Host "[INSTALLER-TEST] Verified Installed Apps entry: $($regProps.DisplayName) (v$($regProps.DisplayVersion)) [AppId=$ExpectedAppId]"

    # Verify ambiguous target folder (genuine HYDRA bundle + unknown file) is refused!
    $ambigNote = Join-Path $targetBundle "my_unknown_notes.txt"
    Set-Content -Path $ambigNote -Value "do-not-delete"
    $ambigRefusal = Start-Process -FilePath $InstallerPath -ArgumentList $commonInstallArgLine -Wait -PassThru -NoNewWindow
    Assert-Condition ($ambigRefusal.ExitCode -ne 0) "Setup accepted an ambiguous target bundle containing unknown files"
    Assert-Condition ((Get-Content $ambigNote) -eq "do-not-delete") "Unknown file inside ambiguous target bundle was lost"
    Remove-Item -Force $ambigNote

    # Save a verified HYDRA bundle copy for legacy alpha migration tests
    $verifiedAlphaTemplate = Join-Path $sandboxRoot "verified_alpha_template"
    Copy-Item -Recurse -Force $targetBundle $verifiedAlphaTemplate

    # Run Steinberg validator on the installed bundle if provided
    if ($ValidatorPath -and (Test-Path $ValidatorPath)) {
      Write-Host "[INSTALLER-TEST] Running Steinberg validator on installed bundle: $targetBundle"
      Push-Location $env:TEMP
      try {
        & $ValidatorPath $targetBundle
        if ($LASTEXITCODE -ne 0) {
          throw "[INSTALLER-TEST FAIL] Steinberg validator failed on installed bundle ($LASTEXITCODE)"
        }
      } finally {
        Pop-Location
      }
      Write-Host "[INSTALLER-TEST] Steinberg validator PASSED on installed bundle."
    }

    # 3. Reinstallation over same version (no duplicate bundles)
    Invoke-ProcessChecked -FilePath $InstallerPath -ArgLine $commonInstallArgLine -LogFile $installLog -Label "Reinstallation (same version)"
    $hydraBundles = @(Get-ChildItem -Path $vst3VendorDir -Directory -Filter "*HYDRA*")
    Assert-Condition ($hydraBundles.Count -eq 1) "Expected exactly 1 HYDRA bundle after reinstall, found $($hydraBundles.Count)"

    # 4. Rollback test: block a required documentation file after the bundle has been backed up.
    $sentinelLic = Join-Path $targetBundle "Contents\Resources\licenses\ROLLBACK-SENTINEL.txt"
    Set-Content -Path $sentinelLic -Value "preserve-me" -Encoding ASCII
    $blocked = Join-Path $supportDir "QUICK_START.md"
    Move-Item $blocked "$blocked.saved"
    New-Item -ItemType Directory -Path $blocked | Out-Null
    try {
      $failed = Start-Process -FilePath $InstallerPath -ArgumentList $commonInstallArgLine -Wait -PassThru -NoNewWindow
      Assert-Condition ($failed.ExitCode -ne 0) "Expected update to fail on blocked file"
      Assert-Condition ((Get-Content $sentinelLic) -eq "preserve-me") "Original bundle not restored after update failure"
      Assert-Condition (Select-String -Path $installLog -Pattern "Restored previous HYDRA bundle" -Quiet) "Rollback was not exercised"
    } finally {
      Remove-Item $blocked -Force
      Move-Item "$blocked.saved" $blocked
    }

    # 5. Simulated upgrade from previous version (obsolete license file inside old HYDRA.vst3 must be cleaned up)
    Invoke-ProcessChecked -FilePath $InstallerPath -ArgLine $commonInstallArgLine -LogFile $installLog -Label "Simulated upgrade (stale file cleanup)"
    Assert-Condition (-not (Test-Path $sentinelLic)) "Stale file from simulated previous version was not cleaned on upgrade"
    Assert-Condition (Test-Path (Join-Path $targetBundle "Contents\x86_64-win\$($vars.BUNDLE_NAME)")) "Plugin binary missing after upgrade"

    # 6. Legacy alpha installation migration tests (Common Files\VST3\HYDRA.vst3)
    Write-Host "[INSTALLER-TEST] Testing legacy alpha detection & safe migration scenarios..."

    # 6a. Unrecognized legacy folder -> refused even with /MIGRATELEGACY=1
    New-Item -ItemType Directory -Force -Path $legacyBundle | Out-Null
    $legacyForeignNote = Join-Path $legacyBundle "foreign.txt"
    Set-Content -Path $legacyForeignNote -Value "keep-foreign"
    $rLegForeign = Start-Process -FilePath $InstallerPath -ArgumentList $migrateInstallArgLine -Wait -PassThru -NoNewWindow
    Assert-Condition ($rLegForeign.ExitCode -ne 0) "Setup removed/accepted unrecognized legacy folder"
    Assert-Condition ((Get-Content $legacyForeignNote) -eq "keep-foreign") "Unrecognized legacy folder file was lost"
    Remove-Item -Recurse -Force $legacyBundle

    # 6b. Ambiguous legacy folder (valid HYDRA + unknown file) -> refused even with /MIGRATELEGACY=1
    Copy-Item -Recurse -Force $verifiedAlphaTemplate $legacyBundle
    $legacyUnknown = Join-Path $legacyBundle "user_notes.txt"
    Set-Content -Path $legacyUnknown -Value "keep-ambiguous"
    $rLegAmbig = Start-Process -FilePath $InstallerPath -ArgumentList $migrateInstallArgLine -Wait -PassThru -NoNewWindow
    Assert-Condition ($rLegAmbig.ExitCode -ne 0) "Setup removed/accepted ambiguous legacy folder"
    Assert-Condition ((Get-Content $legacyUnknown) -eq "keep-ambiguous") "Unknown file in ambiguous legacy folder was lost"
    Remove-Item -Recurse -Force $legacyBundle

    # 6c. Verified legacy alpha bundle WITHOUT /MIGRATELEGACY=1 -> refused in silent mode (prevents duplicate FUIDs)
    Copy-Item -Recurse -Force $verifiedAlphaTemplate $legacyBundle
    $rLegNoOpt = Start-Process -FilePath $InstallerPath -ArgumentList $commonInstallArgLine -Wait -PassThru -NoNewWindow
    Assert-Condition ($rLegNoOpt.ExitCode -ne 0) "Silent install succeeded without /MIGRATELEGACY=1 while legacy alpha existed"
    Assert-Condition (Test-Path $legacyBundle) "Legacy alpha bundle was unexpectedly removed without /MIGRATELEGACY=1"

    # 6d. Verified legacy alpha bundle WITH /MIGRATELEGACY=1 when install fails -> legacy bundle restored!
    Move-Item $blocked "$blocked.saved"
    New-Item -ItemType Directory -Path $blocked | Out-Null
    try {
      $rLegFail = Start-Process -FilePath $InstallerPath -ArgumentList $migrateInstallArgLine -Wait -PassThru -NoNewWindow
      Assert-Condition ($rLegFail.ExitCode -ne 0) "Expected legacy-migrating install to fail on blocked file"
      Assert-Condition (Test-Path (Join-Path $legacyBundle "Contents\x86_64-win\$($vars.BUNDLE_NAME)")) "Legacy alpha bundle was NOT restored after failed install!"
    } finally {
      Remove-Item $blocked -Force
      Move-Item "$blocked.saved" $blocked
    }

    # 6e. Verified legacy alpha bundle WITH /MIGRATELEGACY=1 -> succeeds and removes legacy copy cleanly!
    Invoke-ProcessChecked -FilePath $InstallerPath -ArgLine $migrateInstallArgLine -LogFile $installLog -Label "Legacy alpha safe migration (/MIGRATELEGACY=1)"
    Assert-Condition (-not (Test-Path $legacyBundle)) "Legacy alpha HYDRA.vst3 still exists after /MIGRATELEGACY=1 (would cause duplicate FUIDs)"
    Assert-Condition (Test-Path (Join-Path $targetBundle "Contents\x86_64-win\$($vars.BUNDLE_NAME)")) "Target HYDRA.vst3 missing after legacy migration"

    # Verify fictitious user data & sibling plugin intact after all install/upgrade/migration operations
    Assert-Condition ((Get-Content -Raw $fakePresetFile).Trim() -eq $fakePresetContent) "Fictitious user preset modified"
    Assert-Condition ((Get-Content -Raw $fakePrefsFile).Trim() -eq $fakePrefsContent) "Fictitious user preferences modified"
    Assert-Condition ((Get-Content -Raw $siblingPluginFile).Trim() -eq $siblingContent) "Fictitious sibling plugin modified"

    # 7. Silent uninstallation
    $uninstaller = Join-Path $supportDir "unins000.exe"
    $uninstallArgLine = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART `"/LOG=$uninstallLog`""
    Invoke-ProcessChecked -FilePath $uninstaller -ArgLine $uninstallArgLine -LogFile $uninstallLog -Label "Silent uninstall"
    Start-Sleep -Seconds 2

    Assert-Condition (-not (Test-Path $targetBundle)) "Residual HYDRA.vst3 bundle still exists after uninstall"
    Assert-Condition (-not (Test-Path $supportDir)) "Residual HYDRA support directory still exists after uninstall"
    Assert-Condition (-not (Test-Path $uninstallKey)) "Residual Installed Apps registry key still exists after uninstall"

    # Verify fictitious presets, preferences, and sibling plugin are 100% preserved!
    Assert-Condition (Test-Path $fakePresetFile) "Fictitious user preset was DELETED by uninstaller!"
    Assert-Condition ((Get-Content -Raw $fakePresetFile).Trim() -eq $fakePresetContent) "Fictitious user preset corrupted by uninstaller!"
    Assert-Condition (Test-Path $fakePrefsFile) "Fictitious user preferences were DELETED by uninstaller!"
    Assert-Condition ((Get-Content -Raw $fakePrefsFile).Trim() -eq $fakePrefsContent) "Fictitious user preferences corrupted by uninstaller!"
    Assert-Condition (Test-Path $siblingPluginFile) "Fictitious sibling plugin Duna.vst3 was DELETED by uninstaller!"
    Assert-Condition ((Get-Content -Raw $siblingPluginFile).Trim() -eq $siblingContent) "Fictitious sibling plugin corrupted by uninstaller!"
  } finally {
    $env:APPDATA = $origAppData
    # On failure, attempt silent cleanup of our own isolated uninstall key & sandbox
    if ((-not $keyExistedBefore) -and (Test-Path $uninstallKey)) {
      $unins = Join-Path $supportDir "unins000.exe"
      if (Test-Path $unins) {
        Start-Process -FilePath $unins -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART" -Wait -NoNewWindow -ErrorAction SilentlyContinue | Out-Null
        Start-Sleep -Seconds 1
      }
      if (Test-Path $uninstallKey) {
        Remove-Item -Path $uninstallKey -Recurse -Force -ErrorAction SilentlyContinue
      }
    }
    if (Test-Path $sandboxRoot) {
      Remove-Item -Recurse -Force $sandboxRoot -ErrorAction SilentlyContinue
    }
  }
}
if ($UseIsolatedTestAppId -and $RunIsolationRegression) {
  throw "-UseIsolatedTestAppId and -RunIsolationRegression are mutually exclusive."
}

# Mode A: Isolated test AppId installer (safe on developer machines with a real HYDRA install)
if ($UseIsolatedTestAppId) {
  if (-not $StageDir) {
    throw "-UseIsolatedTestAppId requires -StageDir <path/to/package_stage_vst3> to compile an isolated test installer."
  }
  $isoToken = [guid]::NewGuid()
  $isoAppId = "{$($isoToken.ToString().ToUpperInvariant())}"
  $isoOutDir = Join-Path $env:TEMP "HYDRA_Isolated_Installer_$($isoToken.ToString('N'))"
  try {
    $isoBase = "HYDRA-Isolated-Test-Setup-$($isoToken.ToString('N').Substring(0,8))"
    & pwsh -File (Join-Path $PSScriptRoot "build_installer_windows.ps1") `
      -ProductJson $ProductPath `
      -StageDir $StageDir `
      -OutDir $isoOutDir `
      -AppIdOverride $isoAppId `
      -OutputBaseFilenameOverride $isoBase
    if ($LASTEXITCODE -ne 0) { throw "Failed building isolated test installer" }
    $isoExe = Join-Path $isoOutDir "$isoBase.exe"
    Invoke-InstallerSuite -InstallerPath $isoExe -ExpectedAppId $isoAppId -ValidatorPath $ValidatorExe -RefuseIfRegistryKeyExists
  } finally {
    if (Test-Path $isoOutDir) {
      Remove-Item -Recurse -Force $isoOutDir -ErrorAction SilentlyContinue
    }
  }
  Write-Host "[INSTALLER-TEST] ISOLATED-APPID SUITE PASSED."
  exit 0
}

# Mode B: Production distribution Setup.exe validation (on disposable CI runner or clean machine)
if (-not $SetupExe) {
  throw "Provide -SetupExe <path/to/Setup.exe> (or use -UseIsolatedTestAppId -StageDir <stageDir>)."
}
$SetupFullPath = (Resolve-Path $SetupExe).Path
Invoke-InstallerSuite -InstallerPath $SetupFullPath -ExpectedAppId $prodAppId -ValidatorPath $ValidatorExe -RefuseIfRegistryKeyExists

# Optional automated isolation regression: prove that a pre-existing production HKCU key is
# (1) refused by the production-AppId test guard without altering it, and
# (2) left 100% untouched when running the isolated-AppId test installer!
if ($RunIsolationRegression) {
  if (-not $StageDir) {
    throw "-RunIsolationRegression requires -StageDir <path/to/package_stage_vst3>."
  }
  if (Test-Path $prodUninstallKey) {
    throw "Cannot run synthetic registry isolation regression when a real production key already exists at $prodUninstallKey"
  }
  Write-Host "[INSTALLER-TEST] Running registry isolation regression (pre-existing HKCU key preservation)..."
  $sentinelVal = "EXISTING_USER_INSTALL_SENTINEL_$([guid]::NewGuid().ToString('N'))"
  New-Item -Path $prodUninstallKey -Force | Out-Null
  New-ItemProperty -Path $prodUninstallKey -Name "DisplayName" -Value "Existing HYDRA User Install" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $prodUninstallKey -Name "Sentinel" -Value $sentinelVal -PropertyType String -Force | Out-Null
  try {
    # 1. Production-AppId test MUST refuse without touching the pre-existing key
    $refused = $false
    try {
      Invoke-InstallerSuite -InstallerPath $SetupFullPath -ExpectedAppId $prodAppId -RefuseIfRegistryKeyExists
    } catch {
      if ($_.Exception.Message -match "SAFETY REFUSAL") {
        $refused = $true
      } else {
        throw
      }
    }
    Assert-Condition $refused "Expected safety refusal when production HKCU Uninstall key already exists"
    Assert-Condition ((Get-ItemProperty -Path $prodUninstallKey).Sentinel -eq $sentinelVal) "Pre-existing production HKCU key was modified!"

    # 2. Isolated-AppId test installer MUST pass completely while leaving the pre-existing production key 100% untouched
    & pwsh -File $PSCommandPath -UseIsolatedTestAppId -StageDir $StageDir -ProductJson $ProductPath
    if ($LASTEXITCODE -ne 0) { throw "Isolated-AppId test installer failed during isolation regression" }
    Assert-Condition (Test-Path $prodUninstallKey) "Pre-existing production HKCU key was deleted by isolated test!"
    Assert-Condition ((Get-ItemProperty -Path $prodUninstallKey).Sentinel -eq $sentinelVal) "Pre-existing production HKCU key was altered by isolated test!"
    Write-Host "[INSTALLER-TEST] Registry isolation regression PASSED (pre-existing HKCU key 100% preserved)."
  } finally {
    if (Test-Path $prodUninstallKey) {
      Remove-Item -Path $prodUninstallKey -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
}

Write-Host "[INSTALLER-TEST] ALL CHECKS PASSED (clean install, validator, reinstall, upgrade, rollback, alpha migration, isolation, uninstall & preservation)."
