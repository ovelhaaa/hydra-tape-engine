<#
.SYNOPSIS
  Build, test, and audit HYDRA Native VSTGUI Preview on Windows x64 (clang-cl + Ninja + /MT).

.DESCRIPTION
  Configures and builds `ui/native/preview` using LLVM clang-cl (MSVC frontend) and Ninja
  with static MSVC C/C++ runtime linking (/MT), executes all native CTest suites, and runs
  `dumpbin /HEADERS` and `dumpbin /DEPENDENTS` to verify an x64 GUI binary with zero
  non-system DLL dependencies.

.EXAMPLE
  pwsh -File scripts/windows/build_native_preview.ps1 -BuildDir build-native-win
#>

[CmdletBinding()]
param(
  [string]$BuildDir = "build-native-win",
  [string]$VstguiDir = "",
  [string]$BuildType = "Release",
  [switch]$SkipTests,
  [switch]$SkipDumpbin
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BuildPath = if ([System.IO.Path]::IsPathRooted($BuildDir)) { $BuildDir } else { Join-Path $RepoRoot $BuildDir }
$SourcePath = Join-Path $RepoRoot "ui\native\preview"

function Import-VsDevEnvIfNeeded {
  if ($env:VSCMD_ARG_TGT_ARCH -eq "x64" -and (Get-Command dumpbin.exe -ErrorAction SilentlyContinue)) {
    Write-Host "[HYDRA-Win] Visual Studio x64 environment already active."
    return
  }

  $vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
  if (-not (Test-Path $vswhere)) {
    Write-Warning "[HYDRA-Win] vswhere.exe not found; assuming compiler/SDK tools are already on PATH."
    return
  }

  $vsPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
  if (-not $vsPath) {
    throw "Visual Studio x64 C++ build tools not found via vswhere.exe."
  }

  $vcvars = Join-Path $vsPath "VC\Auxiliary\Build\vcvars64.bat"
  if (-not (Test-Path $vcvars)) {
    throw "vcvars64.bat not found at $vcvars"
  }

  Write-Host "[HYDRA-Win] Importing Visual Studio x64 environment from $vcvars"
  $cmdOut = cmd.exe /c "`"$vcvars`" >nul && set"
  foreach ($line in $cmdOut) {
    if ($line -match "^([^=]+)=(.*)$") {
      [System.Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], "Process")
    }
  }
}

Import-VsDevEnvIfNeeded

foreach ($tool in @("cmake", "ninja", "clang-cl", "node")) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    throw "Required tool '$tool' was not found on PATH."
  }
}

Write-Host "[HYDRA-Win] clang-cl: $((& clang-cl --version | Select-Object -First 1))"
Write-Host "[HYDRA-Win] cmake:    $((& cmake --version | Select-Object -First 1))"
Write-Host "[HYDRA-Win] ninja:    $(& ninja --version)"
Write-Host "[HYDRA-Win] node:     $(& node --version)"

$cmakeArgs = @(
  "-S", $SourcePath,
  "-B", $BuildPath,
  "-G", "Ninja",
  "-DCMAKE_BUILD_TYPE=$BuildType",
  "-DCMAKE_C_COMPILER=clang-cl",
  "-DCMAKE_CXX_COMPILER=clang-cl",
  "-DHYDRA_MSVC_STATIC_RUNTIME=ON",
  "-DHYDRA_BUILD_NATIVE_PREVIEW=ON",
  "-DHYDRA_BUILD_NATIVE_HEADLESS=ON",
  "-DHYDRA_BUILD_NATIVE_TESTS=ON"
)

if ($VstguiDir -and (Test-Path $VstguiDir)) {
  $cmakeArgs += "-DHYDRA_VSTGUI_DIR=$VstguiDir"
}

Write-Host "[HYDRA-Win] Configuring CMake..."
& cmake @cmakeArgs
if ($LASTEXITCODE -ne 0) { throw "CMake configure failed with exit code $LASTEXITCODE" }

Write-Host "[HYDRA-Win] Building all HYDRA native targets..."
& cmake --build $BuildPath --parallel
if ($LASTEXITCODE -ne 0) { throw "CMake build failed with exit code $LASTEXITCODE" }

if (-not $SkipTests) {
  Write-Host "[HYDRA-Win] Running native CTest suites..."
  & ctest --test-dir $BuildPath --output-on-failure --verbose
  if ($LASTEXITCODE -ne 0) { throw "CTest failed with exit code $LASTEXITCODE" }
}

$exeCandidates = @(
  (Join-Path $BuildPath "bin\HydraNativePreview\HydraNativePreview.exe"),
  (Join-Path $BuildPath "bin\HydraNativePreview.exe")
)
$previewExe = $exeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $previewExe) {
  throw "HydraNativePreview.exe not found in $($exeCandidates -join ', ')"
}

Write-Host "[HYDRA-Win] Built executable: $previewExe"

if (-not $SkipDumpbin) {
  $dumpbin = Get-Command dumpbin.exe -ErrorAction SilentlyContinue
  if (-not $dumpbin) {
    throw "dumpbin.exe not found on PATH; cannot verify static /MT CRT and x64 subsystem."
  }

  $headersText = (& dumpbin.exe /HEADERS $previewExe | Out-String)
  $depsText = (& dumpbin.exe /DEPENDENTS $previewExe | Out-String)

  $auditDir = Join-Path $BuildPath "audit"
  New-Item -ItemType Directory -Force -Path $auditDir | Out-Null
  Set-Content -Path (Join-Path $auditDir "dumpbin_headers.txt") -Value $headersText -Encoding UTF8
  Set-Content -Path (Join-Path $auditDir "dumpbin_dependents.txt") -Value $depsText -Encoding UTF8

  if ($headersText -notmatch "8664 machine \(x64\)") {
    throw "dumpbin /HEADERS did not confirm x64 (8664) architecture."
  }
  if ($headersText -notmatch "Windows GUI") {
    throw "dumpbin /HEADERS did not confirm Windows GUI subsystem."
  }

  $dllMatches = [regex]::Matches($depsText, "(?im)^\s+([A-Za-z0-9._-]+\.dll)\s*$")
  $dlls = @($dllMatches | ForEach-Object { $_.Groups[1].Value })
  Write-Host "[HYDRA-Win] DLL dependencies ($($dlls.Count)): $($dlls -join ', ')"

  $forbiddenPatterns = @(
    "^VCRUNTIME",
    "^MSVCP",
    "^MSVCR",
    "^CONCRT",
    "^ucrtbase",
    "^api-ms-win-crt",
    "^libclang",
    "^libstdc\+\+",
    "^libgcc"
  )
  $violations = @()
  foreach ($dll in $dlls) {
    foreach ($pat in $forbiddenPatterns) {
      if ($dll -match $pat) {
        $violations += $dll
      }
    }
  }
  if ($violations.Count -gt 0) {
    throw "Forbidden non-static runtime DLL dependency detected: $($violations -join ', '). Expected static /MT link."
  }
  Write-Host "[HYDRA-Win] dumpbin audit PASSED (x64 Windows GUI, static /MT CRT, Windows OS DLLs only)."
}
