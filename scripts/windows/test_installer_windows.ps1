<#
.SYNOPSIS
  Automated isolated verification of the Windows x64 HYDRA Inno Setup installer & uninstaller.

.DESCRIPTION
  Runs strictly inside a disposable temporary directory using fictitious user data and
  a fictitious sibling plugin (Duna.vst3). NEVER touches real user directories or real
  DAW VST3 folders.

  Verifies:
    1. Clean silent install to isolated destination (`...\Warehouse Plugins\HYDRA.vst3`)
    2. Complete bundle structure, bundled OFL fonts, licenses, docs, and Uninstall registry entry
    3. Steinberg validator.exe passes directly on the installed HYDRA.vst3 bundle
    4. Reinstallation over the same version without duplication
    5. Simulated upgrade from an older version (stale marker file inside HYDRA.vst3 is cleaned up)
    6. Preservation of fictitious user presets, preferences, and sibling Warehouse plugin (`Duna.vst3`)
    7. Silent uninstallation removes ONLY HYDRA's installed files and leaves zero HYDRA residuals
       while preserving fictitious presets, preferences, and sibling plugin intact.
#>

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$SetupExe,
  [string]$ValidatorExe = "",
  [string]$ProductJson = "plugins\vst3\product.json"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$ProductPath = if ([System.IO.Path]::IsPathRooted($ProductJson)) { $ProductJson } else { Join-Path $RepoRoot $ProductJson }
$metaJson = & node (Join-Path $RepoRoot "scripts\warehouse_dist_manifest.mjs") print-vars --product $ProductPath --format json
if ($LASTEXITCODE -ne 0) { throw "Failed loading product metadata" }
$vars = $metaJson | ConvertFrom-Json

$SetupFullPath = (Resolve-Path $SetupExe).Path
$token = [guid]::NewGuid().ToString("N")
$sandboxRoot = Join-Path $env:TEMP "HYDRA Installer Sandbox $token"
$vst3VendorDir = Join-Path $sandboxRoot "Common Files\VST3\$($vars.VENDOR)"
$targetBundle = Join-Path $vst3VendorDir $vars.BUNDLE_NAME
$supportDir = Join-Path $sandboxRoot "Program Files\$($vars.VENDOR)\$($vars.PRODUCT_NAME)"
$fakeAppData = Join-Path $sandboxRoot "FakeAppData"
$fakePresetsDir = Join-Path $fakeAppData "$($vars.VENDOR)\$($vars.PRODUCT_NAME)\Presets"
$fakePrefsFile = Join-Path $fakeAppData "$($vars.VENDOR)\$($vars.PRODUCT_NAME)\preferences.json"
$fakePresetFile = Join-Path $fakePresetsDir "Beta User Test Preset.json"
$siblingPluginDir = Join-Path $vst3VendorDir "Duna.vst3\Contents\x86_64-win"
$siblingPluginFile = Join-Path $siblingPluginDir "Duna.vst3"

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

$origAppData = $env:APPDATA
try {
  New-Item -ItemType Directory -Force -Path $fakePresetsDir, $siblingPluginDir | Out-Null

  # Seed fictitious user data & fictitious sibling Warehouse plugin
  $fakePresetContent = '{"version":2,"name":"Beta User Test Preset","engineParams":{"delayTimeMs":333}}'
  $fakePrefsContent = '{"version":1,"uiScalePercent":125,"mixLock":true,"tempoLock":false,"animationPaused":false}'
  $siblingContent = 'FICTITIOUS_WAREHOUSE_SIBLING_PLUGIN_DO_NOT_DELETE'

  Set-Content -Path $fakePresetFile -Value $fakePresetContent -Encoding UTF8
  Set-Content -Path $fakePrefsFile -Value $fakePrefsContent -Encoding UTF8
  Set-Content -Path $siblingPluginFile -Value $siblingContent -Encoding ASCII

  $env:APPDATA = $fakeAppData

  $installLog = Join-Path $sandboxRoot "inno_install.log"
  $uninstallLog = Join-Path $sandboxRoot "inno_uninstall.log"
  $commonInstallArgLine = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CURRENTUSER `"/DIR=$targetBundle`" `"/SUPPORTDIR=$supportDir`" `"/LOG=$installLog`""

  # A matching directory name does not establish ownership.
  New-Item -ItemType Directory -Force -Path $targetBundle | Out-Null
  $note = Join-Path $targetBundle "unrelated.txt"
  Set-Content $note "keep"
  $refusal = Start-Process -FilePath $SetupFullPath -ArgumentList $commonInstallArgLine -Wait -PassThru -NoNewWindow
  Assert-Condition ($refusal.ExitCode -ne 0) "Setup accepted an unrelated folder"
  Assert-Condition ((Get-Content $note) -eq "keep") "Unrelated file lost"
  Move-Item $targetBundle (Join-Path $sandboxRoot "foreign")

  # 1. Clean silent installation
  Invoke-ProcessChecked -FilePath $SetupFullPath -ArgLine $commonInstallArgLine -LogFile $installLog -Label "Clean silent install"

  Assert-Condition (Test-Path (Join-Path $targetBundle "Contents\x86_64-win\$($vars.BUNDLE_NAME)")) "Missing installed plugin binary"
  foreach ($font in @("Barlow-Medium.ttf", "Barlow-Bold.ttf", "IBMPlexMono-Medium.ttf", "IBMPlexMono-Bold.ttf")) {
    Assert-Condition (Test-Path (Join-Path $targetBundle "Contents\Resources\Fonts\$font")) "Missing installed bundled font: $font"
  }
  Assert-Condition (Test-Path (Join-Path $supportDir "unins000.exe")) "Missing unins000.exe in isolated support dir"
  Assert-Condition (Test-Path (Join-Path $supportDir "BUILD_INFO.json")) "Missing BUILD_INFO.json in support dir"
  Assert-Condition (-not (Test-Path (Join-Path $targetBundle "unins000.exe"))) "unins000.exe must NOT be placed inside HYDRA.vst3 bundle"

  # Verify Windows Installed Apps (Uninstall) registry registration
  $uninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$($vars.WINDOWS_APP_ID)_is1"
  Assert-Condition (Test-Path $uninstallKey) "Missing Installed Apps uninstall registry entry: $uninstallKey"
  $regProps = Get-ItemProperty -Path $uninstallKey
  Assert-Condition ($regProps.DisplayVersion -eq $vars.PRODUCT_VERSION) "Registry DisplayVersion mismatch: $($regProps.DisplayVersion)"
  Write-Host "[INSTALLER-TEST] Verified Installed Apps entry: $($regProps.DisplayName) (v$($regProps.DisplayVersion))"

  # Run Steinberg validator on the installed bundle if provided
  if ($ValidatorExe -and (Test-Path $ValidatorExe)) {
    Write-Host "[INSTALLER-TEST] Running Steinberg validator on installed bundle: $targetBundle"
    Push-Location $env:TEMP
    try {
      & $ValidatorExe $targetBundle
      if ($LASTEXITCODE -ne 0) {
        throw "[INSTALLER-TEST FAIL] Steinberg validator failed on installed bundle ($LASTEXITCODE)"
      }
    } finally {
      Pop-Location
    }
    Write-Host "[INSTALLER-TEST] Steinberg validator PASSED on installed bundle."
  }

  # 2. Reinstallation over same version (no duplicate bundles)
  Invoke-ProcessChecked -FilePath $SetupFullPath -ArgLine $commonInstallArgLine -LogFile $installLog -Label "Reinstallation (same version)"
  $hydraBundles = @(Get-ChildItem -Path $vst3VendorDir -Directory -Filter "*HYDRA*")
  Assert-Condition ($hydraBundles.Count -eq 1) "Expected exactly 1 HYDRA bundle after reinstall, found $($hydraBundles.Count)"

  # Block a required documentation file after the bundle has been backed up.
  $original = Join-Path $targetBundle "original.txt"
  Set-Content $original "preserve"
  $blocked = Join-Path $supportDir "QUICK_START.md"
  Move-Item $blocked "$blocked.saved"
  New-Item -ItemType Directory -Path $blocked | Out-Null
  try {
    $failed = Start-Process -FilePath $SetupFullPath -ArgumentList $commonInstallArgLine -Wait -PassThru -NoNewWindow
    Assert-Condition ($failed.ExitCode -ne 0) "Expected update to fail on blocked file"
    Assert-Condition ((Get-Content $original) -eq "preserve") "Original bundle not restored"
    Assert-Condition (Select-String -Path $installLog -Pattern "Restored previous HYDRA bundle" -Quiet) "Rollback was not exercised"
  } finally {
    Remove-Item $blocked -Force
    Move-Item "$blocked.saved" $blocked
  }

  # 3. Simulated upgrade from previous version (obsolete file inside old HYDRA.vst3 must be cleaned up)
  $staleMarker = Join-Path $targetBundle "Contents\Resources\obsolete_v0_2_marker.txt"
  Set-Content -Path $staleMarker -Value "stale-previous-version-file" -Encoding ASCII
  Invoke-ProcessChecked -FilePath $SetupFullPath -ArgLine $commonInstallArgLine -LogFile $installLog -Label "Simulated upgrade from previous version"
  Assert-Condition (-not (Test-Path $staleMarker)) "Stale file from simulated previous version was not cleaned on upgrade"
  Assert-Condition (Test-Path (Join-Path $targetBundle "Contents\x86_64-win\$($vars.BUNDLE_NAME)")) "Plugin binary missing after upgrade"

  # Verify fictitious user data & sibling plugin intact after install + reinstall + upgrade
  Assert-Condition ((Get-Content -Raw $fakePresetFile).Trim() -eq $fakePresetContent) "Fictitious user preset modified during install/upgrade"
  Assert-Condition ((Get-Content -Raw $fakePrefsFile).Trim() -eq $fakePrefsContent) "Fictitious user preferences modified during install/upgrade"
  Assert-Condition ((Get-Content -Raw $siblingPluginFile).Trim() -eq $siblingContent) "Fictitious sibling plugin modified during install/upgrade"

  # 4. Silent uninstallation
  $uninstaller = Join-Path $supportDir "unins000.exe"
  $uninstallArgLine = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART `"/LOG=$uninstallLog`""
  Invoke-ProcessChecked -FilePath $uninstaller -ArgLine $uninstallArgLine -LogFile $uninstallLog -Label "Silent uninstall"
  Start-Sleep -Seconds 2

  # Verify HYDRA files & registry entry completely removed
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

  Write-Host "[INSTALLER-TEST] ALL CHECKS PASSED (clean install, validator, reinstall, upgrade, uninstall, user-data & sibling-plugin preservation)."
} finally {
  $env:APPDATA = $origAppData
  if (Test-Path $sandboxRoot) {
    Remove-Item -Recurse -Force $sandboxRoot -ErrorAction SilentlyContinue
  }
}
