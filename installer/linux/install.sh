#!/usr/bin/env bash
set -euo pipefail

# Warehouse Plugins — Reusable Linux VST3 Local Installer
#
# Installs a packaged `.vst3` bundle into the user's VST3 directory without
# administrative privileges, preserving user presets, preferences, and sibling
# Warehouse Plugins installations.
#
# Default destination:
#   ~/.vst3/Warehouse Plugins/HYDRA.vst3

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENDOR_DIR_NAME="Warehouse Plugins"
BUNDLE_NAME="HYDRA.vst3"
PRODUCT_NAME="HYDRA"
PRODUCT_VERSION="unknown"

if [[ -f "${SCRIPT_DIR}/BUILD_INFO.json" ]]; then
  if command -v python3 >/dev/null 2>&1; then
    eval "$(python3 - "${SCRIPT_DIR}/BUILD_INFO.json" <<'PY'
import json, shlex, sys
data = json.load(open(sys.argv[1], encoding="utf-8"))
print(f"VENDOR_DIR_NAME={shlex.quote(str(data.get('vendor', 'Warehouse Plugins')))}")
print(f"BUNDLE_NAME={shlex.quote(str(data.get('bundleName', 'HYDRA.vst3')))}")
print(f"PRODUCT_NAME={shlex.quote(str(data.get('product', 'HYDRA')))}")
print(f"PRODUCT_VERSION={shlex.quote(str(data.get('version', 'unknown')))}")
PY
)"
  fi
fi

# The manifest describes the package, it cannot redirect replacement or removal.
if [[ "$BUNDLE_NAME" != HYDRA.vst3 || "$VENDOR_DIR_NAME" != "Warehouse Plugins" || "$PRODUCT_NAME" != HYDRA ]]; then
  echo "[ERROR] Unexpected HYDRA package identity." >&2
  exit 1
fi

SOURCE_BUNDLE="${SCRIPT_DIR}/${BUNDLE_NAME}"
DEST_ROOT=""
DRY_RUN=0
SKIP_CHECKSUM=0

usage() {
  cat <<EOF
Warehouse Plugins — ${PRODUCT_NAME} (${PRODUCT_VERSION}) Linux VST3 Installer

Usage:
  ./install.sh [options]

Options:
  --dest <dir>       Parent directory where '${BUNDLE_NAME}' will be installed
                     (default: "\$HOME/.vst3/${VENDOR_DIR_NAME}")
  --dry-run          Validate inputs and print planned actions without modifying files
  --skip-checksum    Skip verifying CHECKSUMS.sha256 before copying
  -h, --help         Show this help message

Notes:
  - Installs only '${BUNDLE_NAME}'. No root/sudo privileges required for local install.
  - Preserves existing user presets and preferences under:
      \${XDG_DATA_HOME:-\$HOME/.local/share}/${VENDOR_DIR_NAME}/${PRODUCT_NAME}
  - Preserves other plugins installed in the same '${VENDOR_DIR_NAME}' folder.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dest)
      if [[ $# -lt 2 ]]; then
        echo "[ERROR] --dest requires a directory path." >&2
        exit 2
      fi
      DEST_ROOT="$2"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --skip-checksum)
      SKIP_CHECKSUM=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ -z "${DEST_ROOT}" ]]; then
  if [[ -z "${HOME:-}" ]]; then
    echo "[ERROR] HOME is not set; pass --dest <dir> explicitly." >&2
    exit 1
  fi
  DEST_ROOT="${HOME}/.vst3/${VENDOR_DIR_NAME}"
fi

# Validate source bundle
if [[ ! -d "${SOURCE_BUNDLE}" ]]; then
  echo "[ERROR] Source bundle not found next to install.sh: ${SOURCE_BUNDLE}" >&2
  exit 1
fi
if [[ ! -f "${SOURCE_BUNDLE}/Contents/x86_64-linux/${PRODUCT_NAME}.so" ]]; then
  echo "[ERROR] Source bundle appears incomplete (missing Contents/x86_64-linux/${PRODUCT_NAME}.so)." >&2
  exit 1
fi

# Validate destination safety
validate_dest() {
  local raw="$1"
  if [[ -z "${raw}" ]]; then
    echo "[ERROR] Destination path cannot be empty." >&2
    return 1
  fi
  case "${raw}" in
    /*) ;;
    *)
      echo "[ERROR] Destination path must be an absolute path (got: '${raw}')." >&2
      return 1
      ;;
  esac
  if [[ "${raw}" == *".."* ]]; then
    echo "[ERROR] Destination path must not contain '..' traversal segments: '${raw}'." >&2
    return 1
  fi
  local norm="${raw%/}"
  if [[ -z "${norm}" || "${norm}" == "/" || "${norm}" == "/usr" || "${norm}" == "/etc" || "${norm}" == "/bin" || "${norm}" == "/lib" || "${norm}" == "/var" || "${norm}" == "/tmp" || "${norm}" == "${HOME:-}" ]]; then
    echo "[ERROR] Refusing unsafe top-level destination directory: '${raw}'." >&2
    return 1
  fi
  if [[ -e "${norm}" && ! -d "${norm}" ]]; then
    echo "[ERROR] Destination exists and is not a directory: '${norm}'." >&2
    return 1
  fi
  if [[ -L "${norm}" ]]; then
    echo "[ERROR] Refusing to install into a symlinked destination directory: '${norm}'." >&2
    return 1
  fi
  return 0
}

validate_dest "${DEST_ROOT}"

DEST_ROOT="${DEST_ROOT%/}"
TARGET_BUNDLE="${DEST_ROOT}/${BUNDLE_NAME}"

if [[ -L "${TARGET_BUNDLE}" ]]; then
  echo "[ERROR] Target bundle path is a symlink; refusing to overwrite: '${TARGET_BUNDLE}'." >&2
  exit 1
fi

# SDK moduleinfo.json allows trailing commas. Match both immutable class IDs.
if [[ -e "$TARGET_BUNDLE" ]]; then
  info="$TARGET_BUNDLE/Contents/Resources/moduleinfo.json"
  binary="$TARGET_BUNDLE/Contents/x86_64-linux/HYDRA.so"
  if [[ ! -f "$binary" || ! -s "$binary" || ! -f "$info" ]] ||
     [[ -n "$(find "$TARGET_BUNDLE" -type l -print -quit)" ]] ||
     ! grep -Eq '"CID"[[:space:]]*:[[:space:]]*"5748504C485944524150524F43303330"' "$info" ||
     ! grep -Eq '"CID"[[:space:]]*:[[:space:]]*"5748504C48594452414354524C303330"' "$info"; then
    echo "[ERROR] Unrecognized HYDRA installation. Move it aside before continuing: $TARGET_BUNDLE" >&2
    exit 1
  fi
fi

# Verify package checksums if present
if [[ "${SKIP_CHECKSUM}" -eq 0 && -f "${SCRIPT_DIR}/CHECKSUMS.sha256" ]]; then
  if command -v sha256sum >/dev/null 2>&1; then
    echo "[${PRODUCT_NAME}] Verifying package integrity (CHECKSUMS.sha256)..."
    (cd "${SCRIPT_DIR}" && sha256sum -c --quiet CHECKSUMS.sha256)
    echo "[${PRODUCT_NAME}] Integrity check PASSED."
  else
    echo "[${PRODUCT_NAME}] Warning: sha256sum not found; skipping checksum verification."
  fi
fi

USER_DATA_DIR="${XDG_DATA_HOME:-${HOME:-}/.local/share}/${VENDOR_DIR_NAME}/${PRODUCT_NAME}"

if [[ "${DRY_RUN}" -eq 1 ]]; then
  echo "[DRY-RUN] Product:           ${VENDOR_DIR_NAME} ${PRODUCT_NAME} (${PRODUCT_VERSION})"
  echo "[DRY-RUN] Source bundle:     ${SOURCE_BUNDLE}"
  echo "[DRY-RUN] Target directory:  ${DEST_ROOT}"
  echo "[DRY-RUN] Target bundle:     ${TARGET_BUNDLE}"
  if [[ -d "${TARGET_BUNDLE}" ]]; then
    echo "[DRY-RUN] Existing install:  Will be updated in-place cleanly (no duplicate bundle)."
  else
    echo "[DRY-RUN] Existing install:  None (clean install)."
  fi
  echo "[DRY-RUN] User data kept:    ${USER_DATA_DIR}"
  echo "[DRY-RUN] No files were modified."
  exit 0
fi

mkdir -p "${DEST_ROOT}"

# Stage into a sibling temporary directory and swap atomically so an interrupted copy
# never leaves a broken bundle behind or touches sibling plugins.
TMP_STAGE="$(mktemp -d "${DEST_ROOT}/.${BUNDLE_NAME}.staging.XXXXXX")"
BACKUP_OLD=""
cleanup() {
  if [[ -n "$BACKUP_OLD" && -d "$BACKUP_OLD" && ! -e "$TARGET_BUNDLE" && ! -L "$TARGET_BUNDLE" ]]; then
    mv -T -- "$BACKUP_OLD" "$TARGET_BUNDLE" || echo "Restore manually from $BACKUP_OLD" >&2
  fi
  if [[ -n "${TMP_STAGE}" && -d "${TMP_STAGE}" ]]; then
    rm -rf "${TMP_STAGE}"
  fi
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP

cp -a "${SOURCE_BUNDLE}/." "${TMP_STAGE}/"

if [[ -d "${TARGET_BUNDLE}" ]]; then
  echo "[${PRODUCT_NAME}] Updating existing installation at: ${TARGET_BUNDLE}"
  BACKUP_OLD="$(mktemp -d "${DEST_ROOT}/.${BUNDLE_NAME}.backup.XXXXXX")"
  rmdir "${BACKUP_OLD}"
  mv "${TARGET_BUNDLE}" "${BACKUP_OLD}"
  if mv -T -- "${TMP_STAGE}" "${TARGET_BUNDLE}"; then
    TMP_STAGE=""
    rm -rf "${BACKUP_OLD}"
  else
    # The EXIT trap restores the previous installation.
    echo "[ERROR] Failed to replace existing bundle; attempting rollback." >&2
    exit 1
  fi
else
  echo "[${PRODUCT_NAME}] Installing cleanly to: ${TARGET_BUNDLE}"
  mv -T -- "${TMP_STAGE}" "${TARGET_BUNDLE}"
  TMP_STAGE=""
fi

echo ""
echo "[${PRODUCT_NAME}] Installation complete."
echo "  Installed bundle : ${TARGET_BUNDLE}"
echo "  User presets/prefs preserved at: ${USER_DATA_DIR}"
echo "  Next step: Rescan VST3 plugins in your DAW (REAPER, Bitwig Studio, Ardour)."
