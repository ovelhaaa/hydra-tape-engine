#!/usr/bin/env bash
set -euo pipefail

# Warehouse Plugins — Reusable Linux VST3 Uninstaller
#
# Removes ONLY the installed plugin bundle (`HYDRA.vst3`), preserving:
#   - User presets and preferences
#   - Other plugins installed under `~/.vst3/Warehouse Plugins/`
# Never performs a recursive delete on the general `Warehouse Plugins` folder.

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

DEST_ROOT=""
DRY_RUN=0

usage() {
  cat <<EOF
Warehouse Plugins — ${PRODUCT_NAME} (${PRODUCT_VERSION}) Linux VST3 Uninstaller

Usage:
  ./uninstall.sh [options]

Options:
  --dest <dir>    Parent directory containing '${BUNDLE_NAME}'
                  (default: "\$HOME/.vst3/${VENDOR_DIR_NAME}")
  --dry-run       Show what would be removed without modifying files
  -h, --help      Show this help message

Notes:
  - Removes ONLY '${BUNDLE_NAME}'.
  - Never recursively deletes '${VENDOR_DIR_NAME}' or other Warehouse Plugins.
  - Preserves user presets and preferences under:
      \${XDG_DATA_HOME:-\$HOME/.local/share}/${VENDOR_DIR_NAME}/${PRODUCT_NAME}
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

# Validate destination path strictly before touching anything
case "${DEST_ROOT}" in
  /*) ;;
  *)
    echo "[ERROR] Destination path must be an absolute path (got: '${DEST_ROOT}')." >&2
    exit 1
    ;;
esac
if [[ "${DEST_ROOT}" == *".."* ]]; then
  echo "[ERROR] Destination path must not contain '..' traversal segments: '${DEST_ROOT}'." >&2
  exit 1
fi

DEST_ROOT="${DEST_ROOT%/}"
if [[ -z "${DEST_ROOT}" || "${DEST_ROOT}" == "/" || "${DEST_ROOT}" == "${HOME:-}" || "${DEST_ROOT}" == "/usr" || "${DEST_ROOT}" == "/etc" ]]; then
  echo "[ERROR] Refusing unsafe destination directory: '${DEST_ROOT}'." >&2
  exit 1
fi

TARGET_BUNDLE="${DEST_ROOT}/${BUNDLE_NAME}"
USER_DATA_DIR="${XDG_DATA_HOME:-${HOME:-}/.local/share}/${VENDOR_DIR_NAME}/${PRODUCT_NAME}"

if [[ -L "${DEST_ROOT}" || -L "${TARGET_BUNDLE}" ]]; then
  echo "[ERROR] Refusing to remove symlinked bundle path: '${TARGET_BUNDLE}'." >&2
  exit 1
fi

if [[ ! -e "${TARGET_BUNDLE}" ]]; then
  echo "[${PRODUCT_NAME}] Nothing to remove: '${TARGET_BUNDLE}' is not installed."
  echo "  User presets/preferences untouched at: ${USER_DATA_DIR}"
  exit 0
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

if [[ "${DRY_RUN}" -eq 1 ]]; then
  echo "[DRY-RUN] Would remove ONLY: ${TARGET_BUNDLE}"
  echo "[DRY-RUN] Would remove '${DEST_ROOT}' ONLY if completely empty (via rmdir)."
  echo "[DRY-RUN] User presets & preferences preserved at: ${USER_DATA_DIR}"
  echo "[DRY-RUN] No files were modified."
  exit 0
fi

rm -rf "${TARGET_BUNDLE}"

# Remove parent vendor directory ONLY if completely empty (never rm -rf!).
if [[ -d "${DEST_ROOT}" ]]; then
  rmdir "${DEST_ROOT}" 2>/dev/null || true
fi

echo "[${PRODUCT_NAME}] Uninstalled: ${TARGET_BUNDLE}"
echo "  User presets and preferences were preserved at: ${USER_DATA_DIR}"
echo "  Any other plugins in '${DEST_ROOT}' were left untouched."
