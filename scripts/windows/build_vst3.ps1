<#
.SYNOPSIS
  Build, test, audit, and validate HYDRA.vst3 on Windows x64 (clang-cl + Ninja + /MT).

.DESCRIPTION
  Configures and builds `plugins/vst3` using LLVM clang-cl (MSVC frontend) and Ninja
  with static MSVC CRT linking (/MT), runs all 4 native VST3 CTest suites, audits
  `HYDRA.vst3\Contents\x86_64-win\HYDRA.vst3` via `dumpbin /HEADERS` and
  `dumpbin /DEPENDENTS`, and executes the official Steinberg `validator.exe`.

.EXAMPLE
  pwsh -File scripts/windows/build_vst3.ps1 -BuildDir build-vst3-win -Vst3SdkDir C:\vst3sdk
#>

[CmdletBinding()]
param(
  [string]$BuildDir = "build-vst3-win",
  [string]$Vst3SdkDir = "",
  [string]$BuildType = "Release",
  [switch]$EmitDebugSymbols,
  [switch]$SkipTests,
  [switch]$SkipDumpbin,
  [switch]$SkipValidator
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BuildPath = if ([System.IO.Path]::IsPathRooted($BuildDir)) { $BuildDir } else { Join-Path $RepoRoot $BuildDir }
$SourcePath = Join-Path $RepoRoot "plugins\vst3"

function Import-VsDevEnvIfNeeded {
  if ($env:VSCMD_ARG_TGT_ARCH -eq "x64" -and (Get-Command dumpbin.exe -ErrorAction SilentlyContinue)) {
    Write-Host "[HYDRA-VST3-Win] Visual Studio x64 environment already active."
    return
  }

  $vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
  if (-not (Test-Path $vswhere)) {
    Write-Warning "[HYDRA-VST3-Win] vswhere.exe not found; assuming compiler/SDK tools are already on PATH."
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

  Write-Host "[HYDRA-VST3-Win] Importing Visual Studio x64 environment from $vcvars"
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

Write-Host "[HYDRA-VST3-Win] clang-cl: $((& clang-cl --version | Select-Object -First 1))"
Write-Host "[HYDRA-VST3-Win] cmake:    $((& cmake --version | Select-Object -First 1))"
Write-Host "[HYDRA-VST3-Win] ninja:    $(& ninja --version)"
Write-Host "[HYDRA-VST3-Win] node:     $(& node --version)"

$cmakeArgs = @(
  "-S", $SourcePath,
  "-B", $BuildPath,
  "-G", "Ninja",
  "-DCMAKE_BUILD_TYPE=$BuildType",
  "-DCMAKE_C_COMPILER=clang-cl",
  "-DCMAKE_CXX_COMPILER=clang-cl",
  "-DHYDRA_MSVC_STATIC_RUNTIME=ON",
  "-DHYDRA_BUILD_VST3_TESTS=ON",
  "-DHYDRA_RUN_VST_VALIDATOR_POST_BUILD=OFF"
)

if ($EmitDebugSymbols) {
  $cmakeArgs += "-DHYDRA_EMIT_SEPARATE_DEBUG_SYMBOLS=ON"
}

if ($Vst3SdkDir -and (Test-Path $Vst3SdkDir)) {
  $cmakeArgs += "-DHYDRA_VST3_SDK_DIR=$Vst3SdkDir"
}

Write-Host "[HYDRA-VST3-Win] Configuring CMake..."
& cmake @cmakeArgs
if ($LASTEXITCODE -ne 0) { throw "CMake configure failed ($LASTEXITCODE)" }

Write-Host "[HYDRA-VST3-Win] Building HYDRA.vst3, validator, and all native CTest suites..."
& cmake --build $BuildPath --target HYDRA validator HydraVst3MetadataTest HydraVst3CompatibilityTest HydraVst3ParamContractTest HydraVst3StateCodecTest HydraVst3DspEquivalenceTest HydraVst3TempoSyncTest HydraVst3UserPresetStoreTest HydraVst3HostLifecycleTest --parallel
if ($LASTEXITCODE -ne 0) { throw "CMake build failed ($LASTEXITCODE)" }

$auditDir = Join-Path $BuildPath "audit"
New-Item -ItemType Directory -Force -Path $auditDir | Out-Null

if (-not $SkipTests) {
  Write-Host "[HYDRA-VST3-Win] Running VST3 CTest suites..."
  & ctest --test-dir $BuildPath --output-on-failure --verbose
  if ($LASTEXITCODE -ne 0) { throw "CTest failed ($LASTEXITCODE)" }

  $paramTestExe = Get-ChildItem -Path $BuildPath -Filter "HydraVst3ParamContractTest.exe" -Recurse | Select-Object -First 1
  if ($paramTestExe) {
    & $paramTestExe.FullName --out-json (Join-Path $auditDir "vst3_parameter_mapping_report.json")
    if ($LASTEXITCODE -ne 0) { throw "Parameter contract JSON report generation failed ($LASTEXITCODE)" }
  }
}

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
  throw "Built HYDRA.vst3 bundle not found under $BuildPath"
}

$pluginBinary = Join-Path $vst3Bundle "Contents\x86_64-win\HYDRA.vst3"
if (-not (Test-Path $pluginBinary)) {
  throw "Expected Windows x64 VST3 binary not found at $pluginBinary"
}
Write-Host "[HYDRA-VST3-Win] Built VST3 bundle: $vst3Bundle"

if (-not $SkipDumpbin) {
  $dumpbin = Get-Command dumpbin.exe -ErrorAction SilentlyContinue
  if (-not $dumpbin) {
    throw "dumpbin.exe not found on PATH; cannot verify static /MT CRT and x64 DLL."
  }

  $headersText = (& dumpbin.exe /HEADERS $pluginBinary | Out-String)
  $depsText = (& dumpbin.exe /DEPENDENTS $pluginBinary | Out-String)

  Set-Content -Path (Join-Path $auditDir "dumpbin_vst3_headers.txt") -Value $headersText -Encoding UTF8
  Set-Content -Path (Join-Path $auditDir "dumpbin_vst3_dependents.txt") -Value $depsText -Encoding UTF8

  if ($headersText -notmatch "8664 machine \(x64\)") {
    throw "dumpbin /HEADERS did not confirm x64 (8664) architecture."
  }
  if ($headersText -notmatch "DLL") {
    throw "dumpbin /HEADERS did not confirm Windows DLL characteristic for HYDRA.vst3."
  }

  $dllMatches = [regex]::Matches($depsText, "(?im)^\s+([A-Za-z0-9._-]+\.dll)\s*$")
  $dlls = @($dllMatches | ForEach-Object { $_.Groups[1].Value })
  Write-Host "[HYDRA-VST3-Win] DLL dependencies ($($dlls.Count)): $($dlls -join ', ')"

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
      if ($dll -match $pat) { $violations += $dll }
    }
  }
  if ($violations.Count -gt 0) {
    throw "Forbidden non-static runtime DLL dependency detected: $($violations -join ', '). Expected static /MT link."
  }
  Write-Host "[HYDRA-VST3-Win] dumpbin audit PASSED (x64 DLL, static /MT CRT, Windows OS DLLs only)."
}

if (-not $SkipValidator) {
  $validatorExe = Get-ChildItem -Path $BuildPath -Filter "validator.exe" -Recurse | Select-Object -First 1
  if (-not $validatorExe) {
    throw "Steinberg validator.exe not found under $BuildPath"
  }
  Write-Host "[HYDRA-VST3-Win] Running Steinberg validator: $($validatorExe.FullName) $vst3Bundle"
  $validatorLog = Join-Path $auditDir "validator_windows.log"
  & $validatorExe.FullName $vst3Bundle 2>&1 | Tee-Object -FilePath $validatorLog
  if ($LASTEXITCODE -ne 0) {
    throw "Steinberg validator FAILED on Windows with exit code $LASTEXITCODE (see $validatorLog)"
  }
  Write-Host "[HYDRA-VST3-Win] Steinberg validator PASSED."
}
