#!/usr/bin/env bash
# HYDRA M2.1 — Linux x64 Portable Preview Packaging, ldd Audit & Xvfb Smoke Test
#
# Usage:
#   bash scripts/package_linux_preview.sh \
#     --build-dir build-native-linux \
#     --out-dir artifacts/linux-package \
#     --diag-dir artifacts/linux-diagnostics \
#     --run-smoke-test

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

BUILD_DIR="${REPO_ROOT}/build-native-linux"
OUT_DIR="${REPO_ROOT}/artifacts/linux-package"
DIAG_DIR="${REPO_ROOT}/artifacts/linux-diagnostics"
RUN_SMOKE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --build-dir) BUILD_DIR="$(realpath -m "$2")"; shift 2 ;;
    --out-dir) OUT_DIR="$(realpath -m "$2")"; shift 2 ;;
    --diag-dir) DIAG_DIR="$(realpath -m "$2")"; shift 2 ;;
    --run-smoke-test) RUN_SMOKE=1; shift ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

PREVIEW_BIN=""
for candidate in \
  "${BUILD_DIR}/bin/HydraNativePreview/HydraNativePreview" \
  "${BUILD_DIR}/bin/HydraNativePreview"; do
  if [[ -x "${candidate}" && ! -d "${candidate}" ]]; then
    PREVIEW_BIN="${candidate}"
    break
  fi
done

if [[ -z "${PREVIEW_BIN}" ]]; then
  echo "[HYDRA-Linux-Pkg] FATAL: HydraNativePreview executable not found under ${BUILD_DIR}/bin" >&2
  exit 1
fi

PKG_NAME="Warehouse-HYDRA-NativePreview-Linux-x64"
STAGE_DIR="${OUT_DIR}/${PKG_NAME}"
rm -rf "${STAGE_DIR}"
mkdir -p "${OUT_DIR}" "${DIAG_DIR}" "${STAGE_DIR}/Resources/Fonts" "${STAGE_DIR}/licenses"

cp -f "${PREVIEW_BIN}" "${STAGE_DIR}/HydraNativePreview"
chmod +x "${STAGE_DIR}/HydraNativePreview"
cp -f "${REPO_ROOT}/ui/native/resources/fonts/"* "${STAGE_DIR}/Resources/Fonts/"
cp -f "${REPO_ROOT}/ui/native/resources/licenses/"* "${STAGE_DIR}/licenses/"
cp -f "${REPO_ROOT}/ui/native/resources/fonts/OFL-Barlow.txt" "${STAGE_DIR}/licenses/OFL-Barlow.txt"
cp -f "${REPO_ROOT}/ui/native/resources/fonts/OFL-IBMPlex.txt" "${STAGE_DIR}/licenses/OFL-IBMPlex.txt"

# Audit shared library dependencies via ldd
LDD_AUDIT_FILE="${DIAG_DIR}/linux_ldd_audit.txt"
ldd "${STAGE_DIR}/HydraNativePreview" | tee "${LDD_AUDIT_FILE}"
if grep -q "not found" "${LDD_AUDIT_FILE}"; then
  echo "[HYDRA-Linux-Pkg] FATAL: Unresolved shared library dependency in ldd output!" >&2
  exit 1
fi
if grep -q "${BUILD_DIR}" "${LDD_AUDIT_FILE}"; then
  echo "[HYDRA-Linux-Pkg] FATAL: Executable references build-tree shared library!" >&2
  exit 1
fi

GIT_SHA="${GITHUB_SHA:-$(git -C "${REPO_ROOT}" rev-parse HEAD 2>/dev/null || echo unknown)}"
BUILD_UTC="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
COMPILER_VER="$("${CXX:-c++}" --version 2>/dev/null | head -n 1 || echo unknown)"

cat > "${STAGE_DIR}/BUILD_INFO.txt" <<EOF
Warehouse Plugins — HYDRA Magnetic Tape Echo
=============================================
Application:      HydraNativePreview (Linux x64)
Version:          0.2.1 (Milestone M2.1)
Build Date (UTC): ${BUILD_UTC}
Git Commit:       ${GIT_SHA}
Compiler:         ${COMPILER_VER}
UI Architecture:  Canonical TypeScript -> GeaStack C++20 (@geastack/compiler 1.0.101) -> VSTGUI 4.15.1 (Cairo/X11)
VSTGUI Tag:       vstgui4_15_1 (5db272256172557818b6158cf0bb2c4410bddb25)
Bundled Fonts:    Barlow (Medium, Bold) + IBM Plex Mono (Medium, Bold) [SIL OFL 1.1]
Audio DSP Engine: Not connected in this standalone graphical preview (planned for VST3 milestone)

Shared Library Audit (ldd):
$(cat "${LDD_AUDIT_FILE}")
EOF

cat > "${STAGE_DIR}/README.txt" <<'EOF'
Warehouse Plugins — HYDRA Magnetic Tape Echo
Native Graphical Preview (Linux x64, v0.2.1)
============================================

QUICK START
-----------
1. Extract the entire archive into a normal directory.
2. Keep `Resources/Fonts` alongside the `HydraNativePreview` binary.
3. Run `./HydraNativePreview` from an X11 desktop session.

NOTE:
- This build is a standalone native graphical UI preview without audio processing.
- Runtime system libraries expected on Linux desktop: X11/XCB, Cairo, Fontconfig,
  FreeType, GTK3/GLib, and standard C/C++ runtime libraries (see BUILD_INFO.txt).
- See `licenses/THIRD_PARTY_NOTICES.txt` for bundled open-source and font licenses.
EOF

ARCHIVE_PATH="${OUT_DIR}/${PKG_NAME}.tar.gz"
rm -f "${ARCHIVE_PATH}" "${ARCHIVE_PATH}.sha256"
tar -C "${OUT_DIR}" -czf "${ARCHIVE_PATH}" "${PKG_NAME}"
(
  cd "${OUT_DIR}"
  sha256sum "${PKG_NAME}.tar.gz" > "${PKG_NAME}.tar.gz.sha256"
)
echo "[HYDRA-Linux-Pkg] Created ${ARCHIVE_PATH} ($(stat -c%s "${ARCHIVE_PATH}") bytes)"

if [[ "${RUN_SMOKE}" -eq 1 ]]; then
  TMP_SMOKE="$(mktemp -d /tmp/hydra-linux-smoke.XXXXXX)"
  trap 'rm -rf "${TMP_SMOKE}"' EXIT

  declare -a CASES=("spaces:HYDRA Native Preview Smoke" "unicode_ptbr:HYDRA Prévia Ação")
  for entry in "${CASES[@]}"; do
    CASE_NAME="${entry%%:*}"
    FOLDER_NAME="${entry#*:}"
    EXTRACT_DIR="${TMP_SMOKE}/${FOLDER_NAME}"
    mkdir -p "${EXTRACT_DIR}"
    tar -xzf "${ARCHIVE_PATH}" -C "${EXTRACT_DIR}"

    BIN_EXTRACTED="${EXTRACT_DIR}/${PKG_NAME}/HydraNativePreview"
    DIAG_JSON="${DIAG_DIR}/linux_smoke_${CASE_NAME}_diag.json"
    SHOT_PNG="${DIAG_DIR}/linux_smoke_${CASE_NAME}_screenshot.png"
    rm -f "${DIAG_JSON}" "${SHOT_PNG}"

    echo "[HYDRA-Linux-Smoke] Launching extracted package (${CASE_NAME}) from unrelated CWD (/tmp)..."
    (
      cd /tmp
      # GTK parses argv before VSTGUI launches the delegate.
      HYDRA_PREVIEW_AUTO_CLOSE_MS=1400 \
      HYDRA_PREVIEW_DIAG_REPORT="${DIAG_JSON}" \
      HYDRA_PREVIEW_SCREENSHOT="${SHOT_PNG}" \
        xvfb-run -a -s "-screen 0 1920x1080x24" "${BIN_EXTRACTED}"
    )

    python3 - "${DIAG_JSON}" "${SHOT_PNG}" "${CASE_NAME}" <<'PY'
import json, sys
from pathlib import Path

diag_path, shot_path, case_name = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
if not diag_path.is_file():
    raise SystemExit(f"Missing diagnostic JSON for {case_name}: {diag_path}")
d = json.loads(diag_path.read_text(encoding="utf-8"))
checks = [
    ("nativeRuntimeInitialized", d.get("nativeRuntimeInitialized") is True),
    ("windowCreated", d.get("windowCreated") is True),
    ("editorInitialized", d.get("editorInitialized") is True),
    ("rendererInitialized", d.get("rendererInitialized") is True),
    ("firstFrameRendered", d.get("firstFrameRendered") is True),
    ("framesRendered>=1", int(d.get("framesRendered", 0)) >= 1),
    ("commandsSubmitted>1000", int(d.get("commandsSubmitted", 0)) > 1000),
    ("invalidCommandCount==0", int(d.get("invalidCommandCount", -1)) == 0),
    ("usingBundledSans", d.get("usingBundledSans") is True),
    ("usingBundledMono", d.get("usingBundledMono") is True),
    ("shutdownCompleted", d.get("shutdownCompleted") is True),
    ("exitStatus==0", int(d.get("exitStatus", -1)) == 0),
]
failed = [name for name, ok in checks if not ok]
if failed:
    raise SystemExit(f"Smoke test '{case_name}' failed assertions: {failed}\nReport: {json.dumps(d, indent=2)}")
if not shot_path.is_file() or shot_path.stat().st_size < 10000:
    raise SystemExit(f"Smoke test '{case_name}' screenshot missing or too small: {shot_path}")
print(
    f"[HYDRA-Linux-Smoke] PASS ({case_name}): frames={d['framesRendered']} "
    f"cmds={d['commandsSubmitted']} fonts={d['resolvedSansFont']}/{d['resolvedMonoFont']} "
    f"shot={shot_path.stat().st_size}B"
)
PY
  done
fi
