<#
.SYNOPSIS
  Build the Windows x64 Inno Setup 6 installer for Warehouse Plugins HYDRA (or another product.json).

.EXAMPLE
  pwsh -File scripts/windows/build_installer_windows.ps1 `
    -ProductJson plugins/vst3/product.json `
    -StageDir build-vst3-win/package_stage_vst3 `
    -OutDir artifacts/windows-vst3
#>

[CmdletBinding()]
param(
  [string]$ProductJson = "plugins\vst3\product.json",
  [string]$IssScript = "installer\windows\HYDRA.iss",
  [string]$StageDir = "build-vst3-win\package_stage_vst3",
  [string]$OutDir = "artifacts\windows-vst3",
  [string]$AppIdOverride = "",
  [string]$OutputBaseFilenameOverride = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$ProductPath = if ([System.IO.Path]::IsPathRooted($ProductJson)) { $ProductJson } else { Join-Path $RepoRoot $ProductJson }
$IssPath = if ([System.IO.Path]::IsPathRooted($IssScript)) { $IssScript } else { Join-Path $RepoRoot $IssScript }
$StagePath = if ([System.IO.Path]::IsPathRooted($StageDir)) { $StageDir } else { Join-Path $RepoRoot $StageDir }
$OutPath = if ([System.IO.Path]::IsPathRooted($OutDir)) { $OutDir } else { Join-Path $RepoRoot $OutDir }

if (-not (Test-Path $ProductPath)) { throw "Missing product metadata file: $ProductPath" }
if (-not (Test-Path $IssPath)) { throw "Missing Inno Setup script: $IssPath" }
if (-not (Test-Path $StagePath)) { throw "Missing staged distribution directory: $StagePath" }

$metaJson = & node (Join-Path $RepoRoot "scripts\warehouse_dist_manifest.mjs") print-vars --product $ProductPath --format json
if ($LASTEXITCODE -ne 0) { throw "Failed reading product metadata via warehouse_dist_manifest.mjs" }
$vars = $metaJson | ConvertFrom-Json

# Locate Inno Setup 6 compiler (ISCC.exe)
$iscc = Get-Command iscc.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1
if (-not $iscc) {
  $candidates = @(
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "$env:ProgramFiles\Inno Setup 6\ISCC.exe",
    "C:\ProgramData\chocolatey\bin\ISCC.exe"
  )
  $iscc = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}
if (-not $iscc) {
  throw "Inno Setup 6 compiler (ISCC.exe) not found. Install Inno Setup 6 before building the Windows installer."
}

New-Item -ItemType Directory -Force -Path $OutPath | Out-Null

$effectiveAppId = if ($AppIdOverride) { $AppIdOverride } else { $vars.WINDOWS_APP_ID }
$effectiveBase = if ($OutputBaseFilenameOverride) { $OutputBaseFilenameOverride } else { $vars.WINDOWS_SETUP_BASE }
$effectiveExeName = "$effectiveBase.exe"

Write-Host "[HYDRA-Installer] Compiling $effectiveExeName using $iscc"
Write-Host "[HYDRA-Installer] Product: $($vars.WINDOWS_DISPLAY_NAME) v$($vars.PRODUCT_VERSION) (numeric $($vars.VERSION_NUMERIC))"
if ($AppIdOverride) {
  Write-Host "[HYDRA-Installer] Using isolated test AppId override: $effectiveAppId"
}

$isccArgs = @(
  "/DAppId=$effectiveAppId",
  "/DAppName=$($vars.WINDOWS_DISPLAY_NAME)",
  "/DProductName=$($vars.PRODUCT_NAME)",
  "/DAppPublisher=$($vars.VENDOR)",
  "/DAppVersion=$($vars.PRODUCT_VERSION)",
  "/DAppVersionNumeric=$($vars.VERSION_NUMERIC)",
  "/DBundleName=$($vars.BUNDLE_NAME)",
  "/DSourceStageDir=$StagePath",
  "/DOutputDir=$OutPath",
  "/DOutputBaseFilename=$effectiveBase",
  $IssPath
)

& $iscc @isccArgs
if ($LASTEXITCODE -ne 0) { throw "ISCC.exe failed with exit code $LASTEXITCODE" }

$setupPath = Join-Path $OutPath $effectiveExeName
if (-not (Test-Path $setupPath)) {
  throw "Expected installer executable not produced: $setupPath"
}

$hash = (Get-FileHash -Path $setupPath -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -Path "$setupPath.sha256" -Value "$hash  $effectiveExeName" -Encoding ASCII

$sizeMb = [Math]::Round((Get-Item $setupPath).Length / 1MB, 2)
Write-Host "[HYDRA-Installer] Built: $setupPath ($sizeMb MB)"
Write-Host "[HYDRA-Installer] SHA-256: $hash"
Write-Host "[HYDRA-Installer] Note: Installer is UNSIGNED (beta candidate; SmartScreen warning expected on Windows)."
