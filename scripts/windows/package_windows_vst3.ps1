<#
.SYNOPSIS
  Package HYDRA.vst3 into a self-contained Windows x64 ZIP and run clean-directory validation.

.EXAMPLE
  pwsh -File scripts/windows/package_windows_vst3.ps1 -BuildDir build-vst3-win -OutDir artifacts/windows-vst3 -RunValidatorSmoke
#>

[CmdletBinding()]
param(
  [string]$BuildDir = "build-vst3-win",
  [string]$OutDir = "artifacts\windows-vst3",
  [string]$BuildType = "Release",
  [switch]$RunValidatorSmoke
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BuildPath = if ([System.IO.Path]::IsPathRooted($BuildDir)) { $BuildDir } else { Join-Path $RepoRoot $BuildDir }
$OutPath = if ([System.IO.Path]::IsPathRooted($OutDir)) { $OutDir } else { Join-Path $RepoRoot $OutDir }

$bundleCandidates = @(
  (Join-Path $BuildPath "VST3\$BuildType\HYDRA.vst3"),
  (Join-Path $BuildPath "VST3\HYDRA.vst3")
)
$vst3Bundle = $bundleCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $vst3Bundle) {
  $found = Get-ChildItem -Path $BuildPath -Directory -Filter "HYDRA.vst3" -Recurse | Select-Object -First 1
  if ($found) { $vst3Bundle = $found.FullName }
}
if (-not $vst3Bundle) {
  throw "HYDRA.vst3 bundle not found under $BuildPath"
}

$pluginBinary = Join-Path $vst3Bundle "Contents\x86_64-win\HYDRA.vst3"
$fontsDir = Join-Path $vst3Bundle "Contents\Resources\Fonts"
$licensesDir = Join-Path $vst3Bundle "Contents\Resources\licenses"

if (-not (Test-Path $pluginBinary)) { throw "Missing VST3 binary: $pluginBinary" }
if (-not (Test-Path $fontsDir)) { throw "Missing bundled Fonts directory: $fontsDir" }

$expectedFonts = @(
  "Barlow-Regular.ttf",
  "Barlow-Medium.ttf",
  "Barlow-SemiBold.ttf",
  "Barlow-Bold.ttf",
  "IBMPlexMono-Regular.ttf",
  "IBMPlexMono-Medium.ttf",
  "IBMPlexMono-SemiBold.ttf",
  "IBMPlexMono-Bold.ttf"
)
foreach ($font in $expectedFonts) {
  if (-not (Test-Path (Join-Path $fontsDir $font))) {
    throw "Missing required bundled font inside HYDRA.vst3: $font"
  }
}

$stageDir = Join-Path $BuildPath "package_stage_vst3"
if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
New-Item -ItemType Directory -Force -Path $stageDir, $OutPath | Out-Null

$stagedBundle = Join-Path $stageDir "HYDRA.vst3"
Copy-Item -Recurse -Force $vst3Bundle $stagedBundle

$topLicenses = Join-Path $stageDir "licenses"
New-Item -ItemType Directory -Force -Path $topLicenses | Out-Null
if (Test-Path $licensesDir) {
  Copy-Item -Force (Join-Path $licensesDir "*.txt") $topLicenses
} else {
  Copy-Item -Force (Join-Path $RepoRoot "ui\native\resources\fonts\OFL-*.txt") $topLicenses
}

$gitSha = try { (git -C $RepoRoot rev-parse --short HEAD 2>$null).Trim() } catch { "unknown" }
$buildDateUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

@"
Warehouse Plugins — HYDRA Magnetic Tape Echo (VST3)
Version: 0.3.0-alpha (Windows x64)
===================================================

INSTALLATION (Windows x64)
--------------------------
1. Extract this ZIP archive.
2. Copy the entire folder `HYDRA.vst3` (keep its internal folder structure intact) to:
     C:\Program Files\Common Files\VST3\
   (Or your DAW's custom VST3 scan folder.)
3. Open REAPER (or another VST3 host) and re-scan VST3 plugins:
   REAPER -> Options -> Preferences -> Plug-ins -> VST -> Re-scan.
4. Insert "HYDRA (Warehouse Plugins)" on a stereo audio track.

INSTALAÇÃO RÁPIDA (PT-BR — REAPER)
----------------------------------
1. Extraia este arquivo ZIP.
2. Copie a pasta completa `HYDRA.vst3` para:
     C:\Program Files\Common Files\VST3\
3. No REAPER: Options -> Preferences -> Plug-ins -> VST -> Re-scan.
4. Insira "HYDRA" em uma pista de áudio estéreo (guitarra, synth, bateria ou voz).

NOTES
-----
- Stereo-in / Stereo-out float32 VST3 audio effect (Fx | Delay).
- Built with static MSVC runtime (/MT): no external VC++ Redistributable required.
- Bundled OFL fonts (Barlow & IBM Plex Mono) are self-contained inside HYDRA.vst3.
- See `docs/warehouse-ui/HYDRA_VST3_TESTE_REAPER_PT_BR.md` in the repository for the
  complete REAPER testing checklist.
"@ | Set-Content -Path (Join-Path $stageDir "README.txt") -Encoding UTF8

@"
Product:        HYDRA Magnetic Tape Echo
Manufacturer:   Warehouse Plugins
Format:         VST3 (Fx | Delay)
Version:        0.3.0-alpha
Platform:       Windows x64 (x86_64-win)
Compiler:       LLVM clang-cl + Ninja (static /MT CRT)
VST3 SDK Tag:   v3.8.1_build_84
Git Commit:     $gitSha
Build Date UTC: $buildDateUtc
"@ | Set-Content -Path (Join-Path $stageDir "BUILD_INFO.txt") -Encoding UTF8

$zipName = "Warehouse-HYDRA-VST3-Windows-x64.zip"
$zipPath = Join-Path $OutPath $zipName
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }

Compress-Archive -Path (Join-Path $stageDir "*") -DestinationPath $zipPath -CompressionLevel Optimal
$hash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -Path "$zipPath.sha256" -Value "$hash  $zipName" -Encoding ASCII

Write-Host "[HYDRA-VST3-Pkg] Created: $zipPath"
Write-Host "[HYDRA-VST3-Pkg] SHA-256: $hash"

if ($RunValidatorSmoke) {
  $validatorExe = Get-ChildItem -Path $BuildPath -Filter "validator.exe" -Recurse | Select-Object -First 1
  if (-not $validatorExe) {
    throw "validator.exe not found under $BuildPath for clean-directory smoke test."
  }

  $smokeDirs = @(
    (Join-Path $env:TEMP "HYDRA VST3 Clean Smoke"),
    (Join-Path $env:TEMP "HYDRA VST3 Teste Ação")
  )
  foreach ($sdir in $smokeDirs) {
    if (Test-Path $sdir) { Remove-Item -Recurse -Force $sdir }
    New-Item -ItemType Directory -Force -Path $sdir | Out-Null
    Expand-Archive -Path $zipPath -DestinationPath $sdir -Force

    $extractedBundle = Join-Path $sdir "HYDRA.vst3"
    Write-Host "[HYDRA-VST3-Pkg] Running validator smoke test on extracted bundle: $extractedBundle"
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
  Write-Host "[HYDRA-VST3-Pkg] Clean-directory Unicode/spaces validator smoke tests PASSED."
}
