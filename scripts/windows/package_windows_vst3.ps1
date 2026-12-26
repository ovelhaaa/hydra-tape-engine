<#
.SYNOPSIS
  Package HYDRA.vst3 (or another Warehouse Plugins product.json) into a self-contained
  versioned Windows x64 ZIP with docs, notices, BUILD_INFO.json, CHECKSUMS.sha256,
  separate debug symbol artifact handling, and clean-directory validation.

.EXAMPLE
  pwsh -File scripts/windows/package_windows_vst3.ps1 -BuildDir build-vst3-win -OutDir artifacts/windows-vst3 -RunValidatorSmoke
#>

[CmdletBinding()]
param(
  [string]$BuildDir = "build-vst3-win",
  [string]$OutDir = "artifacts\windows-vst3",
  [string]$SymbolsDir = "",
  [string]$ProductJson = "plugins\vst3\product.json",
  [string]$BuildType = "Release",
  [switch]$RunValidatorSmoke
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BuildPath = if ([System.IO.Path]::IsPathRooted($BuildDir)) { $BuildDir } else { Join-Path $RepoRoot $BuildDir }
$OutPath = if ([System.IO.Path]::IsPathRooted($OutDir)) { $OutDir } else { Join-Path $RepoRoot $OutDir }
$ProductPath = if ([System.IO.Path]::IsPathRooted($ProductJson)) { $ProductJson } else { Join-Path $RepoRoot $ProductJson }
$SymOutPath = if ($SymbolsDir) {
  if ([System.IO.Path]::IsPathRooted($SymbolsDir)) { $SymbolsDir } else { Join-Path $RepoRoot $SymbolsDir }
} else {
  Join-Path $OutPath "debug-symbols"
}

$metaJson = & node (Join-Path $RepoRoot "scripts\warehouse_dist_manifest.mjs") print-vars --product $ProductPath --format json
if ($LASTEXITCODE -ne 0) { throw "Failed loading centralized product metadata from $ProductPath" }
$vars = $metaJson | ConvertFrom-Json

$bundleCandidates = @(
  (Join-Path $BuildPath "VST3\$BuildType\$($vars.BUNDLE_NAME)"),
  (Join-Path $BuildPath "VST3\$($vars.BUNDLE_NAME)")
)
$vst3Bundle = $bundleCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $vst3Bundle) {
  $found = Get-ChildItem -Path $BuildPath -Directory -Filter $vars.BUNDLE_NAME -Recurse | Select-Object -First 1
  if ($found) { $vst3Bundle = $found.FullName }
}
if (-not $vst3Bundle) {
  throw "$($vars.BUNDLE_NAME) bundle not found under $BuildPath"
}

$pluginBinary = Join-Path $vst3Bundle "Contents\x86_64-win\$($vars.BUNDLE_NAME)"
$fontsDir = Join-Path $vst3Bundle "Contents\Resources\Fonts"

if (-not (Test-Path $pluginBinary)) { throw "Missing VST3 binary: $pluginBinary" }
if (-not (Test-Path $fontsDir)) { throw "Missing bundled Fonts directory: $fontsDir" }

$expectedFonts = @(
  "Barlow-Medium.ttf",
  "Barlow-Bold.ttf",
  "IBMPlexMono-Medium.ttf",
  "IBMPlexMono-Bold.ttf"
)
foreach ($font in $expectedFonts) {
  if (-not (Test-Path (Join-Path $fontsDir $font))) {
    throw "Missing required bundled font inside $($vars.BUNDLE_NAME): $font"
  }
}

$stageDir = Join-Path $BuildPath "package_stage_vst3"
if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
New-Item -ItemType Directory -Force -Path $stageDir, $OutPath | Out-Null

$stagedBundle = Join-Path $stageDir $vars.BUNDLE_NAME
Copy-Item -Recurse -Force $vst3Bundle $stagedBundle

# Strip any accidental .pdb / .ilk / .exp / .lib files from the staged public bundle
Get-ChildItem -Path $stagedBundle -Recurse -File | Where-Object {
  $_.Extension -in @(".pdb", ".ilk", ".exp", ".lib")
} | Remove-Item -Force

# Package separate debug symbols (.pdb) if emitted during build
$pdbCandidate = Join-Path $BuildPath "debug_symbols\$($vars.PRODUCT_NAME).pdb"
if (-not (Test-Path $pdbCandidate)) {
  $foundPdb = Get-ChildItem -Path $BuildPath -File -Filter "$($vars.PRODUCT_NAME).pdb" -Recurse | Select-Object -First 1
  if ($foundPdb) { $pdbCandidate = $foundPdb.FullName }
}
if (Test-Path $pdbCandidate) {
  New-Item -ItemType Directory -Force -Path $SymOutPath | Out-Null
  $symZipName = "$($vars.PACKAGE_BASE_NAME)-Windows-x64-Symbols.zip"
  $symZipPath = Join-Path $SymOutPath $symZipName
  if (Test-Path $symZipPath) { Remove-Item -Force $symZipPath }
  Compress-Archive -Path $pdbCandidate -DestinationPath $symZipPath -CompressionLevel Optimal
  $symHash = (Get-FileHash -Path $symZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Content -Path "$symZipPath.sha256" -Value "$symHash  $symZipName" -Encoding ASCII
  Write-Host "[$($vars.PRODUCT_NAME)-VST3-Pkg] Packaged separate debug symbols: $symZipPath"
}

# Stage license texts
$topLicenses = Join-Path $stageDir "licenses"
New-Item -ItemType Directory -Force -Path $topLicenses | Out-Null
Copy-Item -Force (Join-Path $RepoRoot "ui\native\resources\fonts\OFL-*.txt") $topLicenses
Copy-Item -Force (Join-Path $RepoRoot "ui\native\resources\licenses\VSTGUI-LICENSE.txt") $topLicenses
foreach ($extraLic in @("VST3-SDK-MIT-LICENSE.txt", "GEASTACK-APACHE-2.0.txt")) {
  $licSrc = Join-Path $RepoRoot "ui\native\resources\licenses\$extraLic"
  if (Test-Path $licSrc) { Copy-Item -Force $licSrc $topLicenses }
}

# Stage end-user & release documentation
Copy-Item -Force (Join-Path $RepoRoot "docs\user\QUICK_START.md") (Join-Path $stageDir "QUICK_START.md")
Copy-Item -Force (Join-Path $RepoRoot "docs\user\INSTALL_WINDOWS.md") (Join-Path $stageDir "INSTALL.md")
Copy-Item -Force (Join-Path $RepoRoot "CHANGELOG.md") (Join-Path $stageDir "CHANGELOG.md")
Copy-Item -Force (Join-Path $RepoRoot "docs\user\KNOWN_ISSUES.md") (Join-Path $stageDir "KNOWN_ISSUES.md")
Copy-Item -Force (Join-Path $RepoRoot "THIRD_PARTY_NOTICES.md") (Join-Path $stageDir "THIRD_PARTY_NOTICES.md")
Copy-Item -Force (Join-Path $RepoRoot "ui\native\resources\licenses\LICENSE_NOTICE.txt") (Join-Path $stageDir "LICENSE_NOTICE.txt")

$gitFullSha = try { (git -C $RepoRoot rev-parse HEAD 2>$null).Trim() } catch { "unknown" }
$buildDateUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$compilerStr = try { (& clang-cl --version 2>$null | Select-Object -First 1).Trim() } catch { "clang-cl + Ninja (static /MT CRT)" }

@"
$($vars.VENDOR) — $($vars.PRODUCT_FULL_NAME) ($($vars.PLUGIN_FORMAT))
Version: $($vars.PRODUCT_VERSION) ($($vars.RELEASE_CHANNEL)) — Windows x64
====================================================================

BETA CANDIDATE NOTICE
---------------------
This is a controlled beta candidate build for testing and evaluation.
It is NOT a final public release.

Windows SmartScreen notice: This beta installer/binary is not digitally signed
with an Authenticode certificate yet. Windows may show a SmartScreen warning;
verify the SHA-256 checksum against the official beta distribution before running.

INSTALLATION (Windows x64)
--------------------------
Option A (Recommended): Run the Windows installer:
  $($vars.WINDOWS_SETUP_NAME)
  Default destination: C:\Program Files\Common Files\VST3\$($vars.VENDOR)\$($vars.BUNDLE_NAME)

Option B (Manual ZIP installation):
  1. Extract this ZIP archive.
  2. Copy the complete folder ``$($vars.BUNDLE_NAME)`` (keeping its internal structure intact) to:
       C:\Program Files\Common Files\VST3\$($vars.VENDOR)\$($vars.BUNDLE_NAME)
  3. Open your DAW (REAPER, Ableton Live, Cubase, FL Studio, Studio One, Bitwig Studio)
     and rescan VST3 plugins.
  4. Insert "$($vars.PRODUCT_NAME) ($($vars.VENDOR))" on a stereo audio track.

USER DATA & PRESERVATION
------------------------
User presets and preferences are stored separately in:
  %APPDATA%\$($vars.VENDOR)\$($vars.PRODUCT_NAME)\Presets\
  %APPDATA%\$($vars.VENDOR)\$($vars.PRODUCT_NAME)\preferences.json
Upgrades and uninstallation preserve all user presets, preferences, and other
$($vars.VENDOR) plugins.

NOTES
-----
- Stereo-in / Stereo-out float32 VST3 audio effect (Fx | Delay).
- Built with static MSVC runtime (/MT): no external VC++ Redistributable required.
- Bundled OFL fonts (Barlow & IBM Plex Mono) are self-contained inside $($vars.BUNDLE_NAME).
- Zero telemetry, zero online activation, zero DRM, zero background services.
"@ | Set-Content -Path (Join-Path $stageDir "README.txt") -Encoding UTF8

& node (Join-Path $RepoRoot "scripts\warehouse_dist_manifest.mjs") write-build-info `
  --product $ProductPath `
  --out (Join-Path $stageDir "BUILD_INFO.json") `
  --git-commit $gitFullSha `
  --date-utc $buildDateUtc `
  --platform "Windows" `
  --arch "x64" `
  --compiler $compilerStr `
  --sdk-version $vars.VST3_SDK_TAG `
  --geastack-version $vars.GEASTACK_VERSION `
  --config $BuildType
if ($LASTEXITCODE -ne 0) { throw "Failed writing BUILD_INFO.json" }

& node (Join-Path $RepoRoot "scripts\warehouse_dist_manifest.mjs") write-checksums `
  --dir $stageDir `
  --out (Join-Path $stageDir "CHECKSUMS.sha256")
if ($LASTEXITCODE -ne 0) { throw "Failed writing CHECKSUMS.sha256" }

& node (Join-Path $RepoRoot "scripts\warehouse_dist_manifest.mjs") audit-stage `
  --product $ProductPath `
  --dir $stageDir `
  --platform "Windows-x64"
if ($LASTEXITCODE -ne 0) { throw "Distribution stage audit FAILED" }

$zipName = $vars.WINDOWS_ZIP_NAME
$zipPath = Join-Path $OutPath $zipName
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }

Compress-Archive -Path (Join-Path $stageDir "*") -DestinationPath $zipPath -CompressionLevel Optimal
$hash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -Path "$zipPath.sha256" -Value "$hash  $zipName" -Encoding ASCII

Write-Host "[$($vars.PRODUCT_NAME)-VST3-Pkg] Created: $zipPath"
Write-Host "[$($vars.PRODUCT_NAME)-VST3-Pkg] SHA-256: $hash"

if ($RunValidatorSmoke) {
  $validatorExe = Get-ChildItem -Path $BuildPath -Filter "validator.exe" -Recurse | Select-Object -First 1
  if (-not $validatorExe) {
    throw "validator.exe not found under $BuildPath for clean-directory smoke test."
  }

  $token = [guid]::NewGuid().ToString("N")
  $smokeDirs = @(
    (Join-Path $env:TEMP "$($vars.PRODUCT_NAME) VST3 Clean Smoke $token"),
    (Join-Path $env:TEMP "$($vars.PRODUCT_NAME) VST3 Teste Ação $token")
  )
  foreach ($sdir in $smokeDirs) {
    New-Item -ItemType Directory -Path $sdir | Out-Null
    Expand-Archive -Path $zipPath -DestinationPath $sdir -Force

    & node (Join-Path $RepoRoot "scripts\warehouse_dist_manifest.mjs") audit-stage `
      --product $ProductPath `
      --dir $sdir `
      --platform "Windows-x64"
    if ($LASTEXITCODE -ne 0) { throw "Extracted ZIP audit failed in '$sdir'" }

    $extractedBundle = Join-Path $sdir $vars.BUNDLE_NAME
    Write-Host "[$($vars.PRODUCT_NAME)-VST3-Pkg] Running validator smoke test on extracted bundle: $extractedBundle"
    Push-Location $env:TEMP
    try {
      & $validatorExe.FullName $extractedBundle
      if ($LASTEXITCODE -ne 0) {
        throw "Extracted bundle validator smoke test failed in '$sdir' ($LASTEXITCODE)"
      }
    } finally {
      Pop-Location
      Remove-Item -Recurse -Force $sdir -ErrorAction SilentlyContinue
    }
  }
  Write-Host "[$($vars.PRODUCT_NAME)-VST3-Pkg] Clean-directory Unicode/spaces validator smoke tests PASSED."
}
