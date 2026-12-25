#!/usr/bin/env bash
set -euo pipefail

# Package HYDRA.vst3 on Linux x64 into Warehouse-HYDRA-VST3-Linux-x64.tar.gz,
# audit binary dependencies, verify bundled OFL fonts, and run Steinberg validator.

BUILD_DIR="build-vst3-linux"
OUT_DIR="artifacts/linux-vst3"
AUDIT_DIR=""
RUN_VALIDATOR_SMOKE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --build-dir) BUILD_DIR="$2"; shift 2 ;;
    --out-dir) OUT_DIR="$2"; shift 2 ;;
    --audit-dir) AUDIT_DIR="$2"; shift 2 ;;
    --run-validator-smoke) RUN_VALIDATOR_SMOKE=1; shift ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
[[ -z "${AUDIT_DIR}" ]] && AUDIT_DIR="${BUILD_DIR}/audit"

mkdir -p "${OUT_DIR}" "${AUDIT_DIR}"

VST3_BUNDLE="$(find "${BUILD_DIR}" -maxdepth 4 -type d -name "HYDRA.vst3" | head -n 1)"
if [[ -z "${VST3_BUNDLE}" || ! -d "${VST3_BUNDLE}" ]]; then
  echo "[HYDRA-VST3-Linux] ERROR: HYDRA.vst3 bundle not found under ${BUILD_DIR}" >&2
  exit 1
fi

PLUGIN_SO="${VST3_BUNDLE}/Contents/x86_64-linux/HYDRA.so"
FONTS_DIR="${VST3_BUNDLE}/Contents/Resources/Fonts"
LICENSES_DIR="${VST3_BUNDLE}/Contents/Resources/licenses"

if [[ ! -f "${PLUGIN_SO}" ]]; then
  echo "[HYDRA-VST3-Linux] ERROR: Missing plugin binary ${PLUGIN_SO}" >&2
  exit 1
fi

for f in Barlow-Regular.ttf Barlow-Medium.ttf Barlow-SemiBold.ttf Barlow-Bold.ttf \
         IBMPlexMono-Regular.ttf IBMPlexMono-Medium.ttf IBMPlexMono-SemiBold.ttf IBMPlexMono-Bold.ttf; do
  if [[ ! -f "${FONTS_DIR}/${f}" ]]; then
    echo "[HYDRA-VST3-Linux] ERROR: Missing bundled font ${FONTS_DIR}/${f}" >&2
    exit 1
  fi
done

echo "[HYDRA-VST3-Linux] Auditing ELF headers & shared library dependencies..."
readelf -h "${PLUGIN_SO}" > "${AUDIT_DIR}/readelf_linux_vst3.txt"
ldd "${PLUGIN_SO}" > "${AUDIT_DIR}/ldd_linux_vst3.txt"
cat "${AUDIT_DIR}/ldd_linux_vst3.txt"

if grep -q "not found" "${AUDIT_DIR}/ldd_linux_vst3.txt"; then
  echo "[HYDRA-VST3-Linux] ERROR: Unresolved shared library dependency in HYDRA.so" >&2
  exit 1
fi

VALIDATOR_BIN="$(find "${BUILD_DIR}" -type f -name "validator" -executable | head -n 1)"
if [[ -z "${VALIDATOR_BIN}" ]]; then
  echo "[HYDRA-VST3-Linux] ERROR: Steinberg validator executable not found under ${BUILD_DIR}" >&2
  exit 1
fi

echo "[HYDRA-VST3-Linux] Running Steinberg validator on ${VST3_BUNDLE}..."
xvfb-run -a -s "-screen 0 1920x1080x24" "${VALIDATOR_BIN}" "${VST3_BUNDLE}" | tee "${AUDIT_DIR}/validator_linux.log"

STAGE_DIR="${BUILD_DIR}/package_stage_vst3"
rm -rf "${STAGE_DIR}"
mkdir -p "${STAGE_DIR}/licenses"

cp -a "${VST3_BUNDLE}" "${STAGE_DIR}/HYDRA.vst3"
if [[ -d "${LICENSES_DIR}" ]]; then
  cp -a "${LICENSES_DIR}/"*.txt "${STAGE_DIR}/licenses/"
else
  cp -a "${REPO_ROOT}/ui/native/resources/fonts/OFL-"*.txt "${STAGE_DIR}/licenses/"
fi

GIT_SHA="$(git -C "${REPO_ROOT}" rev-parse --short HEAD 2>/dev/null || echo unknown)"
BUILD_DATE_UTC="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

cat > "${STAGE_DIR}/README.txt" <<'EOF'
Warehouse Plugins — HYDRA Magnetic Tape Echo (VST3)
Version: 0.3.0-alpha (Linux x64)
===================================================

INSTALLATION (Linux x64)
------------------------
1. Extract this archive.
2. Copy the `HYDRA.vst3` directory to:
     ~/.vst3/
   (or system-wide `/usr/local/lib/vst3/`).
3. Rescan VST3 plugins in your DAW (REAPER, Bitwig, Ardour, Carla, etc.).
4. Insert "HYDRA (Warehouse Plugins)" on a stereo audio track.
EOF

cat > "${STAGE_DIR}/BUILD_INFO.txt" <<EOF
Product:        HYDRA Magnetic Tape Echo
Manufacturer:   Warehouse Plugins
Format:         VST3 (Fx | Delay)
Version:        0.3.0-alpha
Platform:       Linux x64 (x86_64-linux)
VST3 SDK Tag:   v3.8.1_build_84
Git Commit:     ${GIT_SHA}
Build Date UTC: ${BUILD_DATE_UTC}
EOF

TAR_NAME="Warehouse-HYDRA-VST3-Linux-x64.tar.gz"
TAR_PATH="${OUT_DIR}/${TAR_NAME}"
tar -C "${STAGE_DIR}" -czf "${TAR_PATH}" .
(cd "${OUT_DIR}" && sha256sum "${TAR_NAME}" > "${TAR_NAME}.sha256")
echo "[HYDRA-VST3-Linux] Created: ${TAR_PATH}"
cat "${TAR_PATH}.sha256"

if [[ "${RUN_VALIDATOR_SMOKE}" -eq 1 ]]; then
  SMOKE_DIR="$(mktemp -d "/tmp/HYDRA VST3 Smoke XXXXXX")"
  trap 'rm -rf "${SMOKE_DIR}"' EXIT
  tar -xzf "${TAR_PATH}" -C "${SMOKE_DIR}"
  echo "[HYDRA-VST3-Linux] Running clean-directory validator smoke test in ${SMOKE_DIR}..."
  (cd /tmp && xvfb-run -a -s "-screen 0 1920x1080x24" "${VALIDATOR_BIN}" "${SMOKE_DIR}/HYDRA.vst3")
  echo "[HYDRA-VST3-Linux] Clean-directory validator smoke test PASSED."
fi
