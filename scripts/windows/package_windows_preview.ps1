<#
.SYNOPSIS
  Package self-contained Warehouse-HYDRA-NativePreview-Windows-x64.zip and run clean-directory smoke tests.

.DESCRIPTION
  Stages `HydraNativePreview.exe`, bundled OFL fonts (`Resources/Fonts`), third-party licenses,
  `README.txt`, and `BUILD_INFO.txt` into `Warehouse-HYDRA-NativePreview-Windows-x64.zip` + `.sha256`.
  With `-RunSmokeTest`, extracts the ZIP into two clean temporary paths outside the build tree
  (one with spaces, one with Portuguese Unicode characters) and launches from an unrelated CWD,
  strictly verifying the structured JSON diagnostic report and rendered screenshot PNG.
#>

[CmdletBinding()]
param(
  [string]$BuildDir = "build-native-win",
  [string]$OutDir = "artifacts/windows-package",
  [string]$DiagOutDir = "artifacts/windows-diagnostics",
  [switch]$RunSmokeTest
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BuildPath = if ([System.IO.Path]::IsPathRooted($BuildDir)) { $BuildDir } else { Join-Path $RepoRoot $BuildDir }
$OutPath = if ([System.IO.Path]::IsPathRooted($OutDir)) { $OutDir } else { Join-Path $RepoRoot $OutDir }
$DiagPath = if ([System.IO.Path]::IsPathRooted($DiagOutDir)) { $DiagOutDir } else { Join-Path $RepoRoot $DiagOutDir }

$exeCandidates = @(
  (Join-Path $BuildPath "bin\HydraNativePreview\HydraNativePreview.exe"),
  (Join-Path $BuildPath "bin\HydraNativePreview.exe")
)
$previewExe = $exeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $previewExe) {
  throw "HydraNativePreview.exe not found. Run scripts/windows/build_native_preview.ps1 first."
}

$fontsSrc = Join-Path $RepoRoot "ui\native\resources\fonts"
$licensesSrc = Join-Path $RepoRoot "ui\native\resources\licenses"

$packageName = "Warehouse-HYDRA-NativePreview-Windows-x64"
$stageRoot = Join-Path $OutPath $packageName
if (Test-Path $stageRoot) { Remove-Item -Recurse -Force $stageRoot }
New-Item -ItemType Directory -Force -Path $OutPath, $DiagPath, $stageRoot | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stageRoot "Resources\Fonts") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stageRoot "licenses") | Out-Null

# 1. Stage executable, fonts, and licenses
Copy-Item -Path $previewExe -Destination (Join-Path $stageRoot "HydraNativePreview.exe") -Force
Copy-Item -Path (Join-Path $fontsSrc "*") -Destination (Join-Path $stageRoot "Resources\Fonts") -Force
Copy-Item -Path (Join-Path $licensesSrc "*") -Destination (Join-Path $stageRoot "licenses") -Force
Copy-Item -Path (Join-Path $fontsSrc "OFL-Barlow.txt") -Destination (Join-Path $stageRoot "licenses\OFL-Barlow.txt") -Force
Copy-Item -Path (Join-Path $fontsSrc "OFL-IBMPlex.txt") -Destination (Join-Path $stageRoot "licenses\OFL-IBMPlex.txt") -Force

# 2. Collect build provenance
$gitSha = $env:GITHUB_SHA
if (-not $gitSha) {
  try { $gitSha = (& git -C $RepoRoot rev-parse HEAD 2>$null).Trim() } catch { $gitSha = "unknown" }
}
if (-not $gitSha) { $gitSha = "unknown" }

$clangVer = "unknown"
if (Get-Command clang-cl -ErrorAction SilentlyContinue) {
  $clangVer = (& clang-cl --version | Select-Object -First 1).Trim()
}

$dumpbinDepsFile = Join-Path $BuildPath "audit\dumpbin_dependents.txt"
$dllSummary = if (Test-Path $dumpbinDepsFile) {
  $text = Get-Content -Raw $dumpbinDepsFile
  $m = [regex]::Matches($text, "(?im)^\s+([A-Za-z0-9._-]+\.dll)\s*$")
  ($m | ForEach-Object { $_.Groups[1].Value }) -join ", "
} else {
  "(dumpbin audit not present)"
}

$buildUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

$buildInfo = @"
Warehouse Plugins — HYDRA Magnetic Tape Echo
=============================================
Application:      HydraNativePreview (Windows x64)
Version:          0.2.1 (Milestone M2.1)
Build Date (UTC): $buildUtc
Git Commit:       $gitSha
Compiler:         $clangVer
MSVC CRT:         Static (/MT)
UI Architecture:  Canonical TypeScript -> GeaStack C++20 (@geastack/compiler 1.0.101) -> VSTGUI 4.15.1 (Direct2D/DirectWrite)
VSTGUI Tag:       vstgui4_15_1 (5db272256172557818b6158cf0bb2c4410bddb25)
Bundled Fonts:    Barlow (Medium, Bold) + IBM Plex Mono (Medium, Bold) [SIL OFL 1.1]
DLL Dependencies: $dllSummary
Audio DSP Engine: Not connected in this standalone graphical preview (planned for VST3 milestone)
"@
Set-Content -Path (Join-Path $stageRoot "BUILD_INFO.txt") -Value $buildInfo -Encoding UTF8

$readmeTxt = @"
Warehouse Plugins — HYDRA Magnetic Tape Echo
Native Graphical Preview (Windows x64, v0.2.1)
==============================================

[PT-BR] COMO TESTAR ESTA PREVIA
-------------------------------
1. Extraia TODO o conteudo deste ZIP para uma pasta comum (por exemplo: Documentos\HYDRA-Preview).
   Nao execute HydraNativePreview.exe diretamente de dentro do ZIP sem extrair.
2. Mantenha a pasta `Resources\Fonts` ao lado de `HydraNativePreview.exe`.
3. De um duplo clique em `HydraNativePreview.exe`.
   (Se o Windows SmartScreen exibir um aviso porque o binario ainda nao possui assinatura
   comercial de codigo, clique em "Mais informacoes" -> "Executar assim mesmo".)

IMPORTANTE:
- Esta aplicacao e uma PREVIA GRAFICA NATIVA (sem audio DSP conectado nesta etapa).
- O objetivo e avaliar visual, nitidez de fontes, fluidez dos rolos, responsividade
  dos knobs, botoes, abas (MOD/TAPE/REV/WARP/SPRING), presets e redimensionamento
  no Windows antes da integracao VST3.

DICAS DE INTERACAO:
- Arraste verticalmente sobre qualquer knob para girar (segure Shift para ajuste fino).
- Duplo clique em um knob retorna ao valor padrao.
- Roda do mouse sobre um knob ajusta o parametro.
- Clique nas abas inferiores direitas para alternar entre MOD, TAPE, REV, WARP e SPRING.
- Redimensione a janela livremente (a interface escala mantendo proporcao).

[EN] QUICK START
----------------
1. Extract the entire ZIP archive to a normal folder before running.
2. Keep `Resources\Fonts` next to `HydraNativePreview.exe`.
3. Double-click `HydraNativePreview.exe` to open the native VSTGUI preview window.
   Note: This build is a standalone graphical UI preview without audio processing.
   See `licenses\THIRD_PARTY_NOTICES.txt` for bundled open-source and font licenses.
"@
Set-Content -Path (Join-Path $stageRoot "README.txt") -Value $readmeTxt -Encoding UTF8

# 3. Create portable ZIP and SHA-256 checksum
$zipPath = Join-Path $OutPath "$packageName.zip"
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
Compress-Archive -Path $stageRoot -DestinationPath $zipPath -CompressionLevel Optimal

$hash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
$shaFile = "$zipPath.sha256"
Set-Content -Path $shaFile -Value "$hash  $packageName.zip" -Encoding ASCII

$zipBytes = (Get-Item $zipPath).Length
Write-Host "[HYDRA-Win-Pkg] Created $zipPath ($([math]::Round($zipBytes / 1MB, 2)) MB, sha256=$hash)"

# 4. Copy dumpbin audits into diagnostics folder if available
if (Test-Path (Join-Path $BuildPath "audit")) {
  Copy-Item -Path (Join-Path $BuildPath "audit\*") -Destination $DiagPath -Force
}

# 5. Clean-directory extracted smoke tests (spaces + Portuguese Unicode path, unrelated CWD)
if ($RunSmokeTest) {
  $smokeCases = @(
    @{ Name = "spaces"; Folder = "HYDRA Native Preview Smoke" },
    @{ Name = "unicode_ptbr"; Folder = "HYDRA Prévia Ação" }
  )

  $smokeSummary = @()
  $tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("hydra-win-smoke-" + [System.Guid]::NewGuid().ToString("N").Substring(0, 8))

  try {
    foreach ($case in $smokeCases) {
      $extractDir = Join-Path $tempRoot $case.Folder
      New-Item -ItemType Directory -Force -Path $extractDir | Out-Null
      Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force

      $extractedExe = Join-Path $extractDir "$packageName\HydraNativePreview.exe"
      if (-not (Test-Path $extractedExe)) {
        throw "Extracted executable missing for smoke case '$($case.Name)': $extractedExe"
      }

      $diagJson = Join-Path $DiagPath "windows_smoke_$($case.Name)_diag.json"
      $shotPng = Join-Path $DiagPath "windows_smoke_$($case.Name)_screenshot.png"
      if (Test-Path $diagJson) { Remove-Item -Force $diagJson }
      if (Test-Path $shotPng) { Remove-Item -Force $shotPng }

      Write-Host "[HYDRA-Win-Smoke] Launching extracted package ($($case.Name)) from unrelated CWD..."
      $proc = Start-Process -FilePath $extractedExe `
        -ArgumentList @("--auto-close-ms", "1500", "--diag-report", $diagJson, "--screenshot", $shotPng) `
        -WorkingDirectory ([System.IO.Path]::GetTempPath()) `
        -PassThru

      if (-not $proc.WaitForExit(20000)) {
        try { $proc.Kill() } catch {}
        throw "Smoke test '$($case.Name)' timed out after 20 seconds."
      }
      if ($proc.ExitCode -ne 0) {
        throw "Smoke test '$($case.Name)' exited with non-zero code $($proc.ExitCode)."
      }
      if (-not (Test-Path $diagJson)) {
        throw "Smoke test '$($case.Name)' did not write diagnostic report: $diagJson"
      }

      $diag = Get-Content -Raw $diagJson | ConvertFrom-Json
      $checks = @(
        @("nativeRuntimeInitialized", ($diag.nativeRuntimeInitialized -eq $true)),
        @("windowCreated", ($diag.windowCreated -eq $true)),
        @("editorInitialized", ($diag.editorInitialized -eq $true)),
        @("rendererInitialized", ($diag.rendererInitialized -eq $true)),
        @("firstFrameRendered", ($diag.firstFrameRendered -eq $true)),
        @("framesRendered>=1", ($diag.framesRendered -ge 1)),
        @("commandsSubmitted>1000", ($diag.commandsSubmitted -gt 1000)),
        @("invalidCommandCount==0", ($diag.invalidCommandCount -eq 0)),
        @("usingBundledSans", ($diag.usingBundledSans -eq $true)),
        @("usingBundledMono", ($diag.usingBundledMono -eq $true)),
        @("shutdownCompleted", ($diag.shutdownCompleted -eq $true)),
        @("exitStatus==0", ($diag.exitStatus -eq 0))
      )
      $failedChecks = @($checks | Where-Object { -not $_[1] } | ForEach-Object { $_[0] })
      if ($failedChecks.Count -gt 0) {
        throw "Smoke test '$($case.Name)' diagnostic assertions failed: $($failedChecks -join ', '). Report: $(Get-Content -Raw $diagJson)"
      }

      if (-not (Test-Path $shotPng) -or (Get-Item $shotPng).Length -lt 10000) {
        throw "Smoke test '$($case.Name)' screenshot missing or too small: $shotPng"
      }

      Write-Host "[HYDRA-Win-Smoke] PASS ($($case.Name)): frames=$($diag.framesRendered), cmds=$($diag.commandsSubmitted), fonts=$($diag.resolvedSansFont)/$($diag.resolvedMonoFont), shot=$((Get-Item $shotPng).Length)B"
      $smokeSummary += [PSCustomObject]@{
        case = $case.Name
        folder = $case.Folder
        status = "PASS"
        framesRendered = $diag.framesRendered
        commandsSubmitted = $diag.commandsSubmitted
        resolvedSansFont = $diag.resolvedSansFont
        resolvedMonoFont = $diag.resolvedMonoFont
        usingBundledSans = $diag.usingBundledSans
        usingBundledMono = $diag.usingBundledMono
        screenshotBytes = (Get-Item $shotPng).Length
      }
    }
  } finally {
    if (Test-Path $tempRoot) { Remove-Item -Recurse -Force $tempRoot -ErrorAction SilentlyContinue }
  }

  $smokeSummary | ConvertTo-Json -Depth 4 | Set-Content -Path (Join-Path $DiagPath "windows_package_smoke_summary.json") -Encoding UTF8
}
