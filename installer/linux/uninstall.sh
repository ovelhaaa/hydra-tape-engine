#!/usr/bin/env bash
set -euo pipefail

# Warehouse Plugins — Reusable Linux VST3 Uninstaller
#
# Shares the exact locking, identity verification, and pending-backup recovery
# contract with `install.sh`:
#   - Acquires the same per-product, per-destination flock before inspecting or
#     removing any bundle, preventing races with concurrent installs/updates.
#   - Verifies bundle identity (binary + both immutable VST3 FUIDs + strict
#     bundle layout + zero symlinks) while holding the lock.
#   - Detects pending backups from interrupted updates and never deletes
#     unrecognized or ambiguous directories containing unknown files.
#   - Removes ONLY `HYDRA.vst3` (and its verified pending backup if left vacant
#     by an interrupted update), never recursively deleting `Warehouse Plugins`,
#     sibling plugins, or user presets/preferences.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENDOR_DIR_NAME="Warehouse Plugins"
BUNDLE_NAME="HYDRA.vst3"
PRODUCT_NAME="HYDRA"
PRODUCT_VERSION="unknown"

readonly HYDRA_PROC_CID="5748504C485944524150524F43303330"
readonly HYDRA_CTRL_CID="5748504C48594452414354524C303330"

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

# The manifest describes the package; it cannot redirect replacement or removal.
if [[ "$BUNDLE_NAME" != HYDRA.vst3 || "$VENDOR_DIR_NAME" != "Warehouse Plugins" || "$PRODUCT_NAME" != HYDRA ]]; then
  echo "[ERROR] Unexpected HYDRA package identity." >&2
  exit 1
fi

DEST_ROOT=""
DRY_RUN=0
LOCK_TIMEOUT="${HYDRA_LOCK_TIMEOUT:-30}"

usage() {
  cat <<EOF
Warehouse Plugins — ${PRODUCT_NAME} (${PRODUCT_VERSION}) Linux VST3 Uninstaller

Usage:
  ./uninstall.sh [options]

Options:
  --dest <dir>           Parent directory containing '${BUNDLE_NAME}'
                         (default: "\$HOME/.vst3/${VENDOR_DIR_NAME}")
  --lock-timeout <sec>   Seconds to wait for another active HYDRA install/uninstall
                         operation on the same destination (default: 30; 0 = fail fast)
  --dry-run              Show what would be removed without modifying files
  -h, --help             Show this help message

Notes:
  - Removes ONLY '${BUNDLE_NAME}'.
  - Never recursively deletes '${VENDOR_DIR_NAME}' or other Warehouse Plugins.
  - Preserves user presets and preferences under:
      \${XDG_DATA_HOME:-\$HOME/.local/share}/${VENDOR_DIR_NAME}/${PRODUCT_NAME}
  - If you installed with --dest, pass the exact same --dest path to uninstall.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dest)
      if [[ $# -lt 2 || -z "$2" ]]; then
        echo "[ERROR] --dest requires a directory path." >&2
        exit 2
      fi
      DEST_ROOT="$2"
      shift 2
      ;;
    --lock-timeout)
      if [[ $# -lt 2 || ! "$2" =~ ^[0-9]+$ ]]; then
        echo "[ERROR] --lock-timeout requires a non-negative integer." >&2
        exit 2
      fi
      LOCK_TIMEOUT="$2"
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
if [[ -z "${DEST_ROOT}" || "${DEST_ROOT}" == "/" || "${DEST_ROOT}" == "${HOME:-}" || "${DEST_ROOT}" == "/usr" || "${DEST_ROOT}" == "/etc" || "${DEST_ROOT}" == "/bin" || "${DEST_ROOT}" == "/lib" || "${DEST_ROOT}" == "/var" || "${DEST_ROOT}" == "/tmp" ]]; then
  echo "[ERROR] Refusing unsafe destination directory: '${DEST_ROOT}'." >&2
  exit 1
fi

if [[ -L "${DEST_ROOT}" ]]; then
  echo "[ERROR] Refusing symlinked destination directory: '${DEST_ROOT}'." >&2
  exit 1
fi

parent_dir="$(dirname "${DEST_ROOT}")"
if [[ -L "${parent_dir}" ]]; then
  echo "[ERROR] Refusing destination whose parent is a symlink: '${parent_dir}'." >&2
  exit 1
fi

classify_hydra_bundle() {
  local target="$1"
  if [[ -L "${target}" ]]; then
    printf 'SYMLINK\n'
    return 0
  fi
  if [[ ! -e "${target}" ]]; then
    printf 'MISSING\n'
    return 0
  fi
  if [[ ! -d "${target}" ]]; then
    printf 'NOT_DIR\n'
    return 0
  fi

  local first_link
  first_link="$(find "${target}" -type l -print -quit 2>/dev/null || true)"
  if [[ -n "${first_link}" ]]; then
    printf 'AMBIGUOUS:contains symlink (%s)\n' "${first_link#"${target}"/}"
    return 0
  fi

  local binary="${target}/Contents/x86_64-linux/HYDRA.so"
  local info="${target}/Contents/Resources/moduleinfo.json"
  local has_binary=0
  local has_proc_cid=0
  local has_ctrl_cid=0
  local has_foreign_cid=0

  if [[ -f "${binary}" && -s "${binary}" ]]; then
    has_binary=1
  fi
  if [[ -f "${info}" ]]; then
    if grep -Eq "\"CID\"[[:space:]]*:[[:space:]]*\"${HYDRA_PROC_CID}\"" "${info}"; then
      has_proc_cid=1
    fi
    if grep -Eq "\"CID\"[[:space:]]*:[[:space:]]*\"${HYDRA_CTRL_CID}\"" "${info}"; then
      has_ctrl_cid=1
    fi
    local cids
    cids="$(grep -Eo '"CID"[[:space:]]*:[[:space:]]*"[^"]+"' "${info}" | sed -E 's/.*"([^"]+)"$/\1/' || true)"
    while IFS= read -r cid; do
      [[ -z "${cid}" ]] && continue
      if [[ "${cid}" != "${HYDRA_PROC_CID}" && "${cid}" != "${HYDRA_CTRL_CID}" ]]; then
        has_foreign_cid=1
      fi
    done <<< "${cids}"
  fi

  if [[ "${has_foreign_cid}" -eq 1 ]]; then
    printf 'AMBIGUOUS:moduleinfo.json declares non-HYDRA class IDs\n'
    return 0
  fi

  if [[ "${2:-}" != retiring && ( "$has_binary" -eq 0 || "$has_proc_cid" -eq 0 || "$has_ctrl_cid" -eq 0 ) ]]; then
    if [[ "${has_binary}" -eq 1 || "${has_proc_cid}" -eq 1 || "${has_ctrl_cid}" -eq 1 ]]; then
      printf 'AMBIGUOUS:incomplete HYDRA markers (binary=%d, procCID=%d, ctrlCID=%d)\n' "${has_binary}" "${has_proc_cid}" "${has_ctrl_cid}"
    else
      printf 'UNRECOGNIZED\n'
    fi
    return 0
  fi

  local rel
  while IFS= read -r -d '' entry; do
    rel="${entry#"${target}"/}"
    [[ -z "${rel}" || "${rel}" == "${target}" ]] && continue
    if [[ -d "${entry}" ]]; then
      case "${rel}" in
        Contents|Contents/x86_64-linux|Contents/Resources|Contents/Resources/Fonts|Contents/Resources/licenses|Contents/Resources/Snapshots)
          ;;
        *)
          printf 'AMBIGUOUS:unexpected directory inside bundle (%s)\n' "${rel}"
          return 0
          ;;
      esac
    elif [[ -f "${entry}" ]]; then
      case "${rel}" in
        Contents/moduleinfo.json|\
        Contents/x86_64-linux/HYDRA.so|\
        Contents/x86_64-linux/HYDRA.so.dbg|\
        Contents/Resources/moduleinfo.json|\
        Contents/Resources/Fonts/*.ttf|\
        Contents/Resources/Fonts/*.otf|\
        Contents/Resources/licenses/*.txt|\
        Contents/Resources/Snapshots/*.png)
          ;;
        *)
          printf 'AMBIGUOUS:unexpected file inside bundle (%s)\n' "${rel}"
          return 0
          ;;
      esac
    else
      printf 'AMBIGUOUS:non-regular entry inside bundle (%s)\n' "${rel}"
      return 0
    fi
  done < <(find "${target}" -mindepth 1 -print0 2>/dev/null)

  printf 'VALID_HYDRA\n'
  return 0
}

compute_lock_path() {
  local dir_path="$1"
  local canon
  canon="$(realpath -m -- "${dir_path}" 2>/dev/null || printf '%s' "${dir_path}")"
  local lock_dir="${HYDRA_INSTALL_LOCK_DIR:-${XDG_RUNTIME_DIR:-/tmp}/warehouse-plugins-locks-${EUID}}"
  if [[ ! -e "$lock_dir" ]]; then
    mkdir -m 700 -- "$lock_dir" 2>/dev/null || [[ -d "$lock_dir" ]] || return 1
  fi
  if [[ -L "$lock_dir" || ! -d "$lock_dir" || ! -O "$lock_dir" || "$(stat -c %a -- "$lock_dir")" != 700 ]]; then
    echo "[ERROR] Expected a private, owned lock directory (mode 700): $lock_dir" >&2
    return 1
  fi

  local hash
  if command -v sha256sum >/dev/null 2>&1; then
    hash="$(printf '%s' "WarehousePlugins:${PRODUCT_NAME}:${canon}" | sha256sum | awk '{print $1}')"
  else
    hash="$(printf '%s' "WarehousePlugins:${PRODUCT_NAME}:${canon}" | cksum | awk '{print $1 "_" $2}')"
  fi
  local file="$lock_dir/hydra-$hash.lock"
  if [[ -L "$file" || ( -e "$file" && ( ! -f "$file" || ! -O "$file" ) ) ]]; then
    echo "[ERROR] Unsafe lock file: $file" >&2
    return 1
  fi
  printf '%s\n' "$file"
}

if ! command -v flock >/dev/null 2>&1; then
  echo "[ERROR] flock utility is required for safe concurrent locking." >&2
  exit 1
fi

LOCK_FILE="$(compute_lock_path "${DEST_ROOT}")"
exec 9>>"${LOCK_FILE}"
if [[ "${LOCK_TIMEOUT}" -eq 0 ]]; then
  if ! flock -n 9; then
    echo "[ERROR] Another ${PRODUCT_NAME} install/uninstall operation is active for ${DEST_ROOT} (lock: ${LOCK_FILE})." >&2
    exit 75
  fi
else
  if ! flock -w "${LOCK_TIMEOUT}" 9; then
    echo "[ERROR] Timed out (${LOCK_TIMEOUT}s) waiting for another ${PRODUCT_NAME} operation on ${DEST_ROOT}." >&2
    exit 75
  fi
fi

TARGET_BUNDLE="${DEST_ROOT}/${BUNDLE_NAME}"
TXN_FILE="${DEST_ROOT}/.${BUNDLE_NAME}.txn"
USER_DATA_DIR="${XDG_DATA_HOME:-${HOME:-}/.local/share}/${VENDOR_DIR_NAME}/${PRODUCT_NAME}"

# Never guess which legacy copy to remove after an interrupted migration.
for parent in "${HOME:-}/.vst3" "$(dirname -- "$DEST_ROOT")"; do
  for orphan in "$parent/.$BUNDLE_NAME.legacy-migrating."*; do
    [[ -e "$orphan" || -L "$orphan" ]] || continue
    echo "[ERROR] Interrupted legacy migration. Inspect and move this backup aside before retrying: $orphan" >&2
    exit 1
  done
done

promoted=0
classify_pending() {
  local backup="$PENDING_BACKUP_FOUND"
  if [[ -f "$TXN_FILE" && ! -L "$TXN_FILE" && -O "$TXN_FILE" &&
        "$backup" == "$DEST_ROOT/.$BUNDLE_NAME.backup.pending" &&
        -d "$backup" && ! -L "$backup" && -O "$backup" &&
        -d "$TARGET_BUNDLE" && ! -L "$TARGET_BUNDLE" && -O "$TARGET_BUNDLE" ]] &&
     grep -Eq '^STATE=(MOVED_OLD|COMMITTED)$' "$TXN_FILE" &&
     grep -Fxq "BACKUP=${backup##*/}" "$TXN_FILE" &&
     grep -Fxq "BACKUP_ID=$(stat -c '%d:%i' -- "$backup")" "$TXN_FILE" &&
     grep -Fxq "STAGE_ID=$(stat -c '%d:%i' -- "$TARGET_BUNDLE")" "$TXN_FILE" &&
     [[ "$(classify_hydra_bundle "$TARGET_BUNDLE")" == VALID_HYDRA ]]; then
    # A partial cleanup may have removed markers. Still enforce the layout and CID checks.
    promoted=1
    bk_class="$(classify_hydra_bundle "$backup" retiring)"
  else
    bk_class="$(classify_hydra_bundle "$backup")"
  fi
}

# Only reclaim the staging directory identified by the transaction.
recorded_stage() {
  [[ -f "$TXN_FILE" && ! -L "$TXN_FILE" && -O "$TXN_FILE" ]] || return 0
  grep -Fxq "STATE=MOVED_OLD" "$TXN_FILE" || return 0
  local name identity path
  name="$(sed -n 's/^STAGE=//p' "$TXN_FILE")"
  identity="$(sed -n 's/^STAGE_ID=//p' "$TXN_FILE")"
  [[ "$name" =~ ^\.HYDRA\.vst3\.staging\.[a-zA-Z0-9]{6}$ ]] || return 0
  path="$DEST_ROOT/$name"
  [[ -d "$path" && ! -L "$path" && -O "$path" ]] || return 0
  [[ "$identity" == "$(stat -c '%d:%i' -- "$path")" ]] || return 0
  [[ "$(classify_hydra_bundle "$path")" == VALID_HYDRA ]] || return 0
  printf '%s' "$path"
}

# Under exclusive lock, inspect target, staging remnants, and pending backups
BACKUP_LIST=()
if [[ -d "${DEST_ROOT}" ]]; then
  while IFS= read -r -d '' bk; do
    BACKUP_LIST+=("${bk}")
  done < <(find "${DEST_ROOT}" -maxdepth 1 -name ".${BUNDLE_NAME}.backup.*" -print0 2>/dev/null)
fi

if [[ "${#BACKUP_LIST[@]}" -gt 1 ]]; then
  echo "[ERROR] Multiple pending backup directories found under ${DEST_ROOT}; refusing automatic removal." >&2
  printf '  - %s\n' "${BACKUP_LIST[@]}" >&2
  exit 1
fi

PENDING_BACKUP_FOUND=""
if [[ "${#BACKUP_LIST[@]}" -eq 1 ]]; then
  PENDING_BACKUP_FOUND="${BACKUP_LIST[0]}"
  classify_pending
  if [[ "${bk_class}" != "VALID_HYDRA" ]]; then
    echo "[ERROR] Pending backup is not a recognized HYDRA bundle (${bk_class}); refusing to remove: ${PENDING_BACKUP_FOUND}" >&2
    exit 1
  fi
fi

target_class="$(classify_hydra_bundle "${TARGET_BUNDLE}")"
case "${target_class}" in
  MISSING)
    if [[ -z "${PENDING_BACKUP_FOUND}" ]]; then
      echo "[${PRODUCT_NAME}] Nothing to remove: '${TARGET_BUNDLE}' is not installed."
      echo "  User presets/preferences untouched at: ${USER_DATA_DIR}"
      exit 0
    fi
    ;;
  VALID_HYDRA)
    ;;
  SYMLINK)
    echo "[ERROR] Refusing to remove symlinked bundle path: '${TARGET_BUNDLE}'." >&2
    exit 1
    ;;
  NOT_DIR)
    echo "[ERROR] Target path exists and is not a directory; refusing to remove: '${TARGET_BUNDLE}'." >&2
    exit 1
    ;;
  UNRECOGNIZED|AMBIGUOUS:*)
    echo "[ERROR] Unrecognized or ambiguous HYDRA installation (${target_class})." >&2
    echo "        Move it aside manually to preserve unknown files: ${TARGET_BUNDLE}" >&2
    exit 1
    ;;
esac

pending_stage="$(recorded_stage)"
# If both live bundle AND pending backup exist, require explicit COMMITTED txn state to remove backup safely

if [[ -L "${TXN_FILE}" ]]; then
  echo "[ERROR] Refusing symlinked transaction file: ${TXN_FILE}" >&2
  exit 1
fi

if [[ "${target_class}" == "VALID_HYDRA" && -n "${PENDING_BACKUP_FOUND}" && "$promoted" -ne 1 ]]; then
  echo "[ERROR] Both live HYDRA bundle and uncommitted pending backup exist under ${DEST_ROOT}." >&2
  echo "        Inspect and resolve manually before uninstalling:" >&2
  echo "          Target : ${TARGET_BUNDLE}" >&2
  echo "          Backup : ${PENDING_BACKUP_FOUND}" >&2
  exit 1
fi

if [[ "${DRY_RUN}" -eq 1 ]]; then
  if [[ "${target_class}" == "VALID_HYDRA" ]]; then
    echo "[DRY-RUN] Would remove ONLY: ${TARGET_BUNDLE}"
  fi
  if [[ -n "${PENDING_BACKUP_FOUND}" ]]; then
    echo "[DRY-RUN] Would remove verified interrupted-update backup: ${PENDING_BACKUP_FOUND}"
  fi
  if [[ -n "$pending_stage" ]]; then
    echo "[DRY-RUN] Would remove verified transaction stage: $pending_stage"
  fi
  echo "[DRY-RUN] Would remove '${DEST_ROOT}' ONLY if completely empty (via rmdir)."
  echo "[DRY-RUN] User presets & preferences preserved at: ${USER_DATA_DIR}"
  echo "[DRY-RUN] No files were modified."
  exit 0
fi

# Remove verified target bundle, verified pending backup, and stale staging directories
if [[ "${target_class}" == "VALID_HYDRA" ]]; then
  rm -rf "${TARGET_BUNDLE}"
fi
if [[ -n "${PENDING_BACKUP_FOUND}" ]]; then
  echo "[${PRODUCT_NAME}] Removing verified pending backup from interrupted update: ${PENDING_BACKUP_FOUND}"
  rm -rf "${PENDING_BACKUP_FOUND}"
fi
if [[ -n "$pending_stage" ]]; then rm -rf -- "$pending_stage"; fi
if [[ -f "${TXN_FILE}" ]]; then
  rm -f "${TXN_FILE}"
fi

# Remove parent vendor directory ONLY if completely empty (never rm -rf!).
if [[ -d "${DEST_ROOT}" ]]; then
  rmdir "${DEST_ROOT}" 2>/dev/null || true
fi

echo "[${PRODUCT_NAME}] Uninstalled: ${TARGET_BUNDLE}"
echo "  User presets and preferences were preserved at: ${USER_DATA_DIR}"
echo "  Any other plugins in '${DEST_ROOT}' were left untouched."
