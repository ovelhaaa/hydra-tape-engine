#!/usr/bin/env bash
set -euo pipefail

# Warehouse Plugins — Reusable Linux x64 VST3 Packager & Dependency Auditor
#
# Driven by centralized `product.json` metadata via `scripts/warehouse_dist_manifest.mjs`.
# Produces:
#   - Warehouse-HYDRA-<version>-Linux-x64.tar.gz (+ .sha256)
#   - Optional separate debug symbols archive when debug info is present
#   - Detailed ELF, dynamic library, GLIBC/GLIBCXX, and X11/graphics audit logs

BUILD_DIR="build-vst3-linux"
OUT_DIR="artifacts/linux-vst3"
AUDIT_DIR=""
SYMBOLS_DIR=""
PRODUCT_JSON=""
BUILD_CONFIG="Release"
RUN_VALIDATOR_SMOKE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --build-dir) BUILD_DIR="$2"; shift 2 ;;
    --out-dir) OUT_DIR="$2"; shift 2 ;;
    --audit-dir) AUDIT_DIR="$2"; shift 2 ;;
    --symbols-dir) SYMBOLS_DIR="$2"; shift 2 ;;
    --product) PRODUCT_JSON="$2"; shift 2 ;;
    --build-config) BUILD_CONFIG="$2"; shift 2 ;;
    --run-validator-smoke) RUN_VALIDATOR_SMOKE=1; shift ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

BUILD_DIR="$(realpath "${BUILD_DIR}")"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
[[ -z "${PRODUCT_JSON}" ]] && PRODUCT_JSON="${REPO_ROOT}/plugins/vst3/product.json"
[[ -z "${AUDIT_DIR}" ]] && AUDIT_DIR="${BUILD_DIR}/audit"
[[ -z "${SYMBOLS_DIR}" ]] && SYMBOLS_DIR="${OUT_DIR}/debug-symbols"

if [[ "${BUILD_CONFIG}" != "Release" ]]; then
  echo "[package_linux_vst3] ERROR: Distribution packaging requires --build-config Release (got '${BUILD_CONFIG}')." >&2
  exit 1
fi

eval "$(node "${REPO_ROOT}/scripts/warehouse_dist_manifest.mjs" print-vars --product "${PRODUCT_JSON}" --format sh)"

mkdir -p "${OUT_DIR}" "${AUDIT_DIR}"

VST3_BUNDLE="$(find "${BUILD_DIR}" -maxdepth 4 -type d -name "${BUNDLE_NAME}" | head -n 1)"
if [[ -z "${VST3_BUNDLE}" || ! -d "${VST3_BUNDLE}" ]]; then
  echo "[${PRODUCT_NAME}-VST3-Linux] ERROR: ${BUNDLE_NAME} bundle not found under ${BUILD_DIR}" >&2
  exit 1
fi

PLUGIN_SO="${VST3_BUNDLE}/Contents/x86_64-linux/${PRODUCT_NAME}.so"
FONTS_DIR="${VST3_BUNDLE}/Contents/Resources/Fonts"
LICENSES_DIR="${VST3_BUNDLE}/Contents/Resources/licenses"

if [[ ! -f "${PLUGIN_SO}" ]]; then
  echo "[${PRODUCT_NAME}-VST3-Linux] ERROR: Missing plugin binary ${PLUGIN_SO}" >&2
  exit 1
fi

for f in Barlow-Medium.ttf Barlow-Bold.ttf \
         IBMPlexMono-Medium.ttf IBMPlexMono-Bold.ttf; do
  if [[ ! -f "${FONTS_DIR}/${f}" ]]; then
    echo "[${PRODUCT_NAME}-VST3-Linux] ERROR: Missing bundled font ${FONTS_DIR}/${f}" >&2
    exit 1
  fi
done

echo "[${PRODUCT_NAME}-VST3-Linux] Auditing ELF headers, shared libraries & GLIBC/GLIBCXX versions..."
readelf -h "${PLUGIN_SO}" > "${AUDIT_DIR}/readelf_linux_vst3.txt"
ldd "${PLUGIN_SO}" > "${AUDIT_DIR}/ldd_linux_vst3.txt"
cat "${AUDIT_DIR}/ldd_linux_vst3.txt"

if grep -q "not found" "${AUDIT_DIR}/ldd_linux_vst3.txt"; then
  echo "[${PRODUCT_NAME}-VST3-Linux] ERROR: Unresolved shared library dependency in ${PRODUCT_NAME}.so" >&2
  exit 1
fi

# Capture direct DT_NEEDED, max GLIBC / GLIBCXX / GCC symbol versions, and graphics/X11 libs
{
  echo "Warehouse Plugins — ${PRODUCT_NAME} (${PRODUCT_VERSION}) Linux x64 Dynamic Dependency Audit"
  echo "Binary: ${BUNDLE_NAME}/Contents/x86_64-linux/${PRODUCT_NAME}.so"
  echo "Host OS: $(. /etc/os-release 2>/dev/null && echo "${PRETTY_NAME}" || uname -a)"
  echo ""
  echo "=== Direct DT_NEEDED Shared Libraries ==="
  readelf -d "${PLUGIN_SO}" | grep '(NEEDED)' || true
  echo ""
  echo "=== Required GLIBC Symbol Versions ==="
  readelf --version-info "${PLUGIN_SO}" | grep -oE 'GLIBC_[0-9]+(\.[0-9]+)+' | sort -uV || true
  echo ""
  echo "=== Required GLIBCXX Symbol Versions ==="
  readelf --version-info "${PLUGIN_SO}" | grep -oE 'GLIBCXX_[0-9]+(\.[0-9]+)+' | sort -uV || true
  echo ""
  echo "=== Required CXXABI / GCC Symbol Versions ==="
  readelf --version-info "${PLUGIN_SO}" | grep -oE '(CXXABI|GCC)_[0-9]+(\.[0-9]+)+' | sort -uV || true
  echo ""
  echo "=== Full ldd Resolution ==="
  cat "${AUDIT_DIR}/ldd_linux_vst3.txt"
} > "${AUDIT_DIR}/linux_dependency_audit.txt"

VALIDATOR_BIN="$(find "${BUILD_DIR}" -type f -name "validator" -executable | head -n 1)"
if [[ -z "${VALIDATOR_BIN}" ]]; then
  echo "[${PRODUCT_NAME}-VST3-Linux] ERROR: Steinberg validator executable not found under ${BUILD_DIR}" >&2
  exit 1
fi

echo "[${PRODUCT_NAME}-VST3-Linux] Running Steinberg validator on ${VST3_BUNDLE}..."
xvfb-run -a -s "-screen 0 1920x1080x24 -noreset" "${VALIDATOR_BIN}" "${VST3_BUNDLE}" | tee "${AUDIT_DIR}/validator_linux.log"

STAGE_DIR="${BUILD_DIR}/package_stage_vst3"
rm -rf "${STAGE_DIR}"
mkdir -p "${STAGE_DIR}/licenses"

cp -a "${VST3_BUNDLE}" "${STAGE_DIR}/${BUNDLE_NAME}"
STAGED_SO="${STAGE_DIR}/${BUNDLE_NAME}/Contents/x86_64-linux/${PRODUCT_NAME}.so"

# Separate diagnostic debug symbols if present; NEVER ship debug symbols in public packages.
STAGED_DBG="${STAGE_DIR}/${BUNDLE_NAME}/Contents/x86_64-linux/${PRODUCT_NAME}.so.dbg"
LINK_DEBUG="${BUILD_DIR}/debug_symbols/${PRODUCT_NAME}.so.debug"
if [[ -f "${LINK_DEBUG}" ]]; then
  # Reject stale sidecars, including those left by an earlier build.
  build_id() { readelf -n "$1" | awk '/Build ID:/ {print $3}'; }
  id="$(build_id "${STAGED_SO}")"
  [[ -n "$id" && "$id" == "$(build_id "${LINK_DEBUG}")" ]] || {
    echo "Linux symbols do not match the packaged binary" >&2; exit 1;
  }
  readelf -SW "${LINK_DEBUG}" | grep -F '.debug_info ' >/dev/null
  cp "${LINK_DEBUG}" "${STAGED_DBG}"
fi
if [[ -f "${STAGED_DBG}" ]]; then
  mkdir -p "${SYMBOLS_DIR}"
  mv "${STAGED_DBG}" "${SYMBOLS_DIR}/${PRODUCT_NAME}.so.debug"
  SYM_TAR="${SYMBOLS_DIR}/${PACKAGE_BASE_NAME}-Linux-x64-Symbols.tar.gz"
  tar -C "${SYMBOLS_DIR}" -czf "${SYM_TAR}" "${PRODUCT_NAME}.so.debug"
  (cd "${SYMBOLS_DIR}" && sha256sum "$(basename "${SYM_TAR}")" > "$(basename "${SYM_TAR}").sha256")
  rm -f "${SYMBOLS_DIR}/${PRODUCT_NAME}.so.debug"
  echo "[${PRODUCT_NAME}-VST3-Linux] Moved SDK debug symbols out of bundle to: ${SYM_TAR}"
elif readelf -SW "${STAGED_SO}" | grep -F '.debug_info ' >/dev/null; then
  mkdir -p "${SYMBOLS_DIR}"
  SYM_FILE="${SYMBOLS_DIR}/${PRODUCT_NAME}.so.debug"
  objcopy --only-keep-debug "${STAGED_SO}" "${SYM_FILE}"
  strip --strip-debug --strip-unneeded "${STAGED_SO}"
  SYM_TAR="${SYMBOLS_DIR}/${PACKAGE_BASE_NAME}-Linux-x64-Symbols.tar.gz"
  tar -C "${SYMBOLS_DIR}" -czf "${SYM_TAR}" "${PRODUCT_NAME}.so.debug"
  (cd "${SYMBOLS_DIR}" && sha256sum "$(basename "${SYM_TAR}")" > "$(basename "${SYM_TAR}").sha256")
  rm -f "${SYM_FILE}"
  echo "[${PRODUCT_NAME}-VST3-Linux] Separated diagnostic debug symbols to: ${SYM_TAR}"
else
  strip --strip-unneeded "${STAGED_SO}" 2>/dev/null || true
fi

if readelf -SW "${STAGED_SO}" | grep -F '.debug_info ' >/dev/null; then
  echo "[${PRODUCT_NAME}-VST3-Linux] ERROR: Public binary still contains .debug_info sections!" >&2
  exit 1
fi

# Stage license texts (all 5 third-party license texts are mandatory)
cp -a "${REPO_ROOT}/ui/native/resources/fonts/OFL-"*.txt "${STAGE_DIR}/licenses/"
cp -a "${REPO_ROOT}/ui/native/resources/licenses/VSTGUI-LICENSE.txt" "${STAGE_DIR}/licenses/"
for extra_lic in VST3-SDK-MIT-LICENSE.txt GEASTACK-APACHE-2.0.txt; do
  if [[ ! -f "${REPO_ROOT}/ui/native/resources/licenses/${extra_lic}" ]]; then
    echo "[${PRODUCT_NAME}-VST3-Linux] ERROR: Missing required third-party license text: ${extra_lic}" >&2
    exit 1
  fi
  cp -a "${REPO_ROOT}/ui/native/resources/licenses/${extra_lic}" "${STAGE_DIR}/licenses/"
done

# Stage complete end-user & release documentation + manual images so all relative links resolve
cp -a "${REPO_ROOT}/docs/user/QUICK_START.md" "${STAGE_DIR}/QUICK_START.md"
cp -a "${REPO_ROOT}/docs/user/USER_MANUAL.md" "${STAGE_DIR}/USER_MANUAL.md"
cp -a "${REPO_ROOT}/docs/user/INSTALL_LINUX.md" "${STAGE_DIR}/INSTALL.md"
cp -a "${REPO_ROOT}/docs/user/TROUBLESHOOTING.md" "${STAGE_DIR}/TROUBLESHOOTING.md"
cp -a "${REPO_ROOT}/CHANGELOG.md" "${STAGE_DIR}/CHANGELOG.md"
cp -a "${REPO_ROOT}/docs/user/KNOWN_ISSUES.md" "${STAGE_DIR}/KNOWN_ISSUES.md"
cp -a "${REPO_ROOT}/THIRD_PARTY_NOTICES.md" "${STAGE_DIR}/THIRD_PARTY_NOTICES.md"
cp -a "${REPO_ROOT}/ui/native/resources/licenses/LICENSE_NOTICE.txt" "${STAGE_DIR}/LICENSE_NOTICE.txt"
if [[ -d "${REPO_ROOT}/docs/user/images" ]]; then
  cp -a "${REPO_ROOT}/docs/user/images" "${STAGE_DIR}/images"
fi

# Stage Linux install / uninstall helper scripts
cp -a "${REPO_ROOT}/installer/linux/install.sh" "${STAGE_DIR}/install.sh"
cp -a "${REPO_ROOT}/installer/linux/uninstall.sh" "${STAGE_DIR}/uninstall.sh"
chmod +x "${STAGE_DIR}/install.sh" "${STAGE_DIR}/uninstall.sh"

cat > "${STAGE_DIR}/README.txt" <<EOF
${VENDOR} — ${PRODUCT_FULL_NAME} (${PLUGIN_FORMAT})
Version: ${PRODUCT_VERSION} (${RELEASE_CHANNEL}) — Linux x86_64
====================================================================

BETA CANDIDATE NOTICE
---------------------
This is a controlled beta candidate build for testing and evaluation.
It is NOT a final public release.

Before installing, verify the commit SHA, GitHub Actions Run ID, candidate ID,
and SHA-256 checksum published by the maintainer through a trusted channel.

QUICK INSTALLATION (Linux x86_64 — no root required)
----------------------------------------------------
Option A (Automated local installer):
  ./install.sh

  Preview first without modifying files:
  ./install.sh --dry-run

  If upgrading from a legacy alpha install at ~/.vst3/${BUNDLE_NAME}:
  ./install.sh --migrate-legacy

Option B (Manual copy):
  Remove any legacy ~/.vst3/${BUNDLE_NAME} copy first (to avoid duplicate FUIDs),
  then copy the complete \`${BUNDLE_NAME}\` directory to:
    ~/.vst3/${VENDOR}/${BUNDLE_NAME}

After installation, rescan VST3 plugins in your DAW (REAPER, Bitwig Studio,
or Ardour) and insert "${PRODUCT_NAME} (${VENDOR})" on a stereo track.

UNINSTALLATION
--------------
  ./uninstall.sh
  (If you installed with --dest <dir>, pass the same --dest <dir> when updating or uninstalling.)

Your user presets and preferences in:
  \${XDG_DATA_HOME:-\$HOME/.local/share}/${VENDOR}/${PRODUCT_NAME}/
and any other ${VENDOR} plugins are preserved automatically.

INCLUDED DOCUMENTATION
----------------------
- QUICK_START.md          : First steps and shortcuts
- USER_MANUAL.md          : Full manual, MIX/ECHO LVL signal flow & musical examples
- INSTALL.md              : Detailed Linux installation, --dest & legacy alpha migration
- TROUBLESHOOTING.md      : Common issues & recovery steps
- CHANGELOG.md            : Changes in ${PRODUCT_VERSION}
- KNOWN_ISSUES.md         : Verified limitations and known issues
- THIRD_PARTY_NOTICES.md  : Open-source licenses & attributions (see licenses/)
- LICENSE_NOTICE.txt      : Distribution and copyright notice
- BUILD_INFO.json         : Traceable build provenance metadata
- CHECKSUMS.sha256        : SHA-256 checksums for all packaged files
EOF

COMPILER_STR="$(c++ --version 2>/dev/null | head -n 1 || echo unknown)"
GIT_FULL_SHA="$(git -C "${REPO_ROOT}" rev-parse HEAD 2>/dev/null || echo unknown)"
BUILD_DATE_UTC="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

node "${REPO_ROOT}/scripts/warehouse_dist_manifest.mjs" write-build-info \
  --product "${PRODUCT_JSON}" \
  --out "${STAGE_DIR}/BUILD_INFO.json" \
  --git-commit "${GIT_FULL_SHA}" \
  --date-utc "${BUILD_DATE_UTC}" \
  --platform "Linux" \
  --arch "x64" \
  --compiler "${COMPILER_STR}" \
  --sdk-version "${VST3_SDK_TAG}" \
  --geastack-version "${GEASTACK_VERSION}" \
  --config "${BUILD_CONFIG}"

node "${REPO_ROOT}/scripts/warehouse_dist_manifest.mjs" write-checksums \
  --dir "${STAGE_DIR}" \
  --out "${STAGE_DIR}/CHECKSUMS.sha256"

node "${REPO_ROOT}/scripts/warehouse_dist_manifest.mjs" audit-stage \
  --product "${PRODUCT_JSON}" \
  --dir "${STAGE_DIR}" \
  --platform "Linux-x64"

TAR_NAME="${LINUX_TAR_NAME}"
TAR_PATH="${OUT_DIR}/${TAR_NAME}"
tar -C "${STAGE_DIR}" -czf "${TAR_PATH}" .
(cd "${OUT_DIR}" && sha256sum "${TAR_NAME}" > "${TAR_NAME}.sha256")
echo "[${PRODUCT_NAME}-VST3-Linux] Created: ${TAR_PATH}"
cat "${TAR_PATH}.sha256"

if [[ "${RUN_VALIDATOR_SMOKE}" -eq 1 ]]; then
  SMOKE_DIR="$(mktemp -d "/tmp/${PRODUCT_NAME} VST3 Smoke XXXXXX")"
  trap 'rm -rf "${SMOKE_DIR}"' EXIT
  tar -xzf "${TAR_PATH}" -C "${SMOKE_DIR}"
  echo "[${PRODUCT_NAME}-VST3-Linux] Verifying CHECKSUMS.sha256 inside extracted clean directory..."
  (cd "${SMOKE_DIR}" && sha256sum -c --quiet CHECKSUMS.sha256)
  echo "[${PRODUCT_NAME}-VST3-Linux] Running clean-directory validator smoke test in ${SMOKE_DIR}..."
  (cd /tmp && xvfb-run -a -s "-screen 0 1920x1080x24 -noreset" "${VALIDATOR_BIN}" "${SMOKE_DIR}/${BUNDLE_NAME}")
  echo "[${PRODUCT_NAME}-VST3-Linux] Clean-directory validator smoke test PASSED."
fi
