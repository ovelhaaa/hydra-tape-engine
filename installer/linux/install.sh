#!/usr/bin/env bash
set -euo pipefail

# Warehouse Plugins — Reusable Linux VST3 Local Installer
#
# Installs a packaged `.vst3` bundle into the user's VST3 directory without
# administrative privileges, preserving user presets, preferences, and sibling
# Warehouse Plugins installations.
#
# Shared installation / update / recovery / uninstall contract:
#   - Per-product, per-destination advisory exclusive lock via flock(1)
#     (automatically released by the kernel on abrupt termination / SIGKILL).
#   - Same-filesystem staging under DEST_ROOT.
#   - Strict content + immutable VST3 FUID identity verification and unknown-file
#     ambiguity rejection before touching any existing or legacy bundle.
#   - True atomic directory swap via Linux renameat2(RENAME_EXCHANGE) when
#     supported by the kernel/filesystem, with an explicitly logged journaled
#     backup-and-replace fallback and crash recovery on next execution.
#   - Detection and safe transactional migration of legacy alpha installations
#     (`~/.vst3/HYDRA.vst3`), preventing duplicate FUIDs in DAW scans.
#
# Default destination:
#   ~/.vst3/Warehouse Plugins/HYDRA.vst3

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

SOURCE_BUNDLE="${SCRIPT_DIR}/${BUNDLE_NAME}"
DEST_ROOT=""
DRY_RUN=0
SKIP_CHECKSUM=0
MIGRATE_LEGACY=0
NON_INTERACTIVE=0
LOCK_TIMEOUT="${HYDRA_LOCK_TIMEOUT:-30}"

usage() {
  cat <<EOF
Warehouse Plugins — ${PRODUCT_NAME} (${PRODUCT_VERSION}) Linux VST3 Installer

Usage:
  ./install.sh [options]

Options:
  --dest <dir>           Parent directory where '${BUNDLE_NAME}' will be installed
                         (default: "\$HOME/.vst3/${VENDOR_DIR_NAME}")
  --migrate-legacy       Safely migrate and remove a strictly verified legacy alpha
                         installation (e.g. "\$HOME/.vst3/${BUNDLE_NAME}") after
                         installing to the current destination
  --non-interactive      Never prompt for confirmation (fail safely if action needed)
  --lock-timeout <sec>   Seconds to wait for another active HYDRA install/uninstall
                         operation on the same destination (default: 30; 0 = fail fast)
  --dry-run              Validate inputs and print planned actions without modifying files
  --skip-checksum        Skip verifying CHECKSUMS.sha256 before copying
  -h, --help             Show this help message

Notes:
  - Installs only '${BUNDLE_NAME}'. No root/sudo privileges required for local install.
  - Preserves existing user presets and preferences under:
      \${XDG_DATA_HOME:-\$HOME/.local/share}/${VENDOR_DIR_NAME}/${PRODUCT_NAME}
  - Preserves other plugins installed in the same '${VENDOR_DIR_NAME}' folder.
  - Uses Linux renameat2(RENAME_EXCHANGE) for atomic replacement when supported by the
    filesystem, falling back to a journaled backup-and-replace with crash recovery.
  - If you install with --dest, pass the same --dest path for updates and ./uninstall.sh.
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
    --migrate-legacy)
      MIGRATE_LEGACY=1
      shift
      ;;
    --non-interactive)
      NON_INTERACTIVE=1
      shift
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

# Validate destination safety strictly before touching anything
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
  if [[ -L "${norm}" ]]; then
    echo "[ERROR] Refusing to install into a symlinked destination directory: '${norm}'." >&2
    return 1
  fi
  if [[ -e "${norm}" && ! -d "${norm}" ]]; then
    echo "[ERROR] Destination exists and is not a directory: '${norm}'." >&2
    return 1
  fi
  # Ensure no existing ancestor path component is a symlink that redirects unexpectedly
  local parent
  parent="$(dirname "${norm}")"
  if [[ -L "${parent}" ]]; then
    echo "[ERROR] Refusing destination whose parent is a symlink: '${parent}'." >&2
    return 1
  fi
  return 0
}

# Strict content + immutable FUID + allowlist classifier.
# Prints one of: MISSING, SYMLINK, NOT_DIR, UNRECOGNIZED, AMBIGUOUS:<reason>, VALID_HYDRA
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
    # Reject multi-plugin or spoofed bundles that declare any CID other than HYDRA's two immutable CIDs.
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

  # Verify every entry inside the bundle belongs strictly to HYDRA's known VST3 bundle layout.
  # Any unknown file/directory causes AMBIGUOUS so user/foreign data is NEVER deleted.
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

acquire_flock_fd() {
  local fd="$1"
  local lock_file="$2"
  local label="$3"
  if ! command -v flock >/dev/null 2>&1; then
    echo "[ERROR] flock utility is required for safe concurrent locking." >&2
    return 1
  fi
  case "$fd" in
    8) exec 8>>"$lock_file" ;;
    9) exec 9>>"$lock_file" ;;
    *) return 1 ;;
  esac
  if [[ "${LOCK_TIMEOUT}" -eq 0 ]]; then
    if ! flock -n "${fd}"; then
      echo "[ERROR] Another ${PRODUCT_NAME} install/uninstall operation is active for ${label} (lock: ${lock_file})." >&2
      return 75
    fi
  else
    if ! flock -w "${LOCK_TIMEOUT}" "${fd}"; then
      echo "[ERROR] Timed out (${LOCK_TIMEOUT}s) waiting for another ${PRODUCT_NAME} operation on ${label}." >&2
      return 75
    fi
  fi
  return 0
}

# Attempt true Linux atomic directory exchange via renameat2(RENAME_EXCHANGE).
# Returns:
#   0 = exchanged atomically
#   2 = unsupported (ENOSYS / EINVAL / EOPNOTSUPP / no python3) -> caller uses journaled fallback
#   1 = real error (e.g. EACCES, EXDEV)
try_atomic_exchange() {
  local path_a="$1"
  local path_b="$2"
  if [[ "${HYDRA_INSTALL_DISABLE_ATOMIC_EXCHANGE:-0}" == "1" ]]; then
    return 2
  fi
  if ! command -v python3 >/dev/null 2>&1; then
    return 2
  fi
  python3 - "${path_a}" "${path_b}" <<'PY'
import ctypes, errno, os, platform, sys

a = os.fsencode(sys.argv[1])
b = os.fsencode(sys.argv[2])
AT_FDCWD = -100
RENAME_EXCHANGE = 2

try:
    libc = ctypes.CDLL("libc.so.6", use_errno=True)
except OSError:
    sys.exit(2)

rc = -1
if hasattr(libc, "renameat2"):
    fn = libc.renameat2
    fn.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
    fn.restype = ctypes.c_int
    rc = fn(AT_FDCWD, a, AT_FDCWD, b, RENAME_EXCHANGE)
else:
    arch = platform.machine()
    syscall_map = {"x86_64": 316, "aarch64": 276, "i686": 353, "i386": 353}
    nr = syscall_map.get(arch)
    if nr is None:
        sys.exit(2)
    rc = libc.syscall(nr, AT_FDCWD, a, AT_FDCWD, b, RENAME_EXCHANGE)

if rc == 0:
    sys.exit(0)
err = ctypes.get_errno()
if err in (errno.ENOSYS, errno.EINVAL, errno.EOPNOTSUPP, getattr(errno, "ENOTSUP", errno.EOPNOTSUPP)):
    sys.exit(2)
sys.stderr.write(f"[ERROR] renameat2(RENAME_EXCHANGE) failed: errno={err} ({os.strerror(err)})\n")
sys.exit(1)
PY
}

# Validate source bundle first
src_class="$(classify_hydra_bundle "${SOURCE_BUNDLE}")"
if [[ "${src_class}" != "VALID_HYDRA" ]]; then
  echo "[ERROR] Source bundle next to install.sh is invalid or incomplete (${src_class}): ${SOURCE_BUNDLE}" >&2
  exit 1
fi

validate_dest "${DEST_ROOT}"
DEST_ROOT="${DEST_ROOT%/}"
TARGET_BUNDLE="${DEST_ROOT}/${BUNDLE_NAME}"
TXN_FILE="${DEST_ROOT}/.${BUNDLE_NAME}.txn"
PENDING_BACKUP="${DEST_ROOT}/.${BUNDLE_NAME}.backup.pending"
USER_DATA_DIR="${XDG_DATA_HOME:-${HOME:-}/.local/share}/${VENDOR_DIR_NAME}/${PRODUCT_NAME}"

# Discover candidate legacy alpha installation paths (e.g. ~/.vst3/HYDRA.vst3)
LEGACY_CANDIDATES=()
check_legacy_path() {
  local part="$1"
  while [[ -n "$part" && "$part" != / ]]; do
    if [[ -L "$part" ]]; then
      echo "[ERROR] Refusing legacy migration through a symlink: $part" >&2
      return 1
    fi
    part="$(dirname -- "$part")"
    [[ "$part" != . ]] || break
  done
}

add_legacy_candidate() {
  local cand="$1"
  [[ -e "$cand" || -L "$cand" ]] || return 0
  check_legacy_path "$cand"
  [[ "$cand" -ef "$TARGET_BUNDLE" ]] && return 0
  if (( ${#LEGACY_CANDIDATES[@]} )); then
    [[ "$cand" -ef "${LEGACY_CANDIDATES[0]}" ]] && return 0
    echo "[ERROR] Multiple legacy locations found. Resolve them before migration." >&2
    return 1
  fi
  LEGACY_CANDIDATES+=("$cand")
}

if [[ -n "${HOME:-}" ]]; then
  add_legacy_candidate "${HOME}/.vst3/${BUNDLE_NAME}"
fi
if [[ "$(basename "${DEST_ROOT}")" == "${VENDOR_DIR_NAME}" ]]; then
  add_legacy_candidate "$(dirname "${DEST_ROOT}")/${BUNDLE_NAME}"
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

# Acquire per-product per-destination exclusive lock (and legacy parent lock in sorted order if needed)
DEST_LOCK_FILE="$(compute_lock_path "${DEST_ROOT}")"
LEGACY_LOCK_FILE=""
if [[ "${#LEGACY_CANDIDATES[@]}" -gt 0 ]]; then
  LEGACY_PARENT_DIR="$(dirname "${LEGACY_CANDIDATES[0]}")"
  LEGACY_LOCK_FILE="$(compute_lock_path "${LEGACY_PARENT_DIR}")"
  if [[ "${LEGACY_LOCK_FILE}" == "${DEST_LOCK_FILE}" ]]; then
    LEGACY_LOCK_FILE=""
  fi
fi

if [[ -n "${LEGACY_LOCK_FILE}" ]]; then
  if [[ "${DEST_LOCK_FILE}" < "${LEGACY_LOCK_FILE}" ]]; then
    acquire_flock_fd 9 "${DEST_LOCK_FILE}" "${DEST_ROOT}"
    acquire_flock_fd 8 "${LEGACY_LOCK_FILE}" "${LEGACY_PARENT_DIR}"
  else
    acquire_flock_fd 8 "${LEGACY_LOCK_FILE}" "${LEGACY_PARENT_DIR}"
    acquire_flock_fd 9 "${DEST_LOCK_FILE}" "${DEST_ROOT}"
  fi
else
  acquire_flock_fd 9 "${DEST_LOCK_FILE}" "${DEST_ROOT}"
fi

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

# Inspect and recover any pending backups / interrupted staging under the exclusive lock
PENDING_RECOVERY_NEEDED=0
PENDING_BACKUP_FOUND=""


if [[ -d "${DEST_ROOT}" ]]; then
  # Read transaction journal if present
  if [[ -L "${TXN_FILE}" ]]; then
    echo "[ERROR] Refusing symlinked transaction file: ${TXN_FILE}" >&2
    exit 1
  fi


  pending_stage="$(recorded_stage)"
  # Detect any pending backup directories (.HYDRA.vst3.backup.pending or .HYDRA.vst3.backup.*)
  BACKUP_LIST=()
  while IFS= read -r -d '' bk; do
    BACKUP_LIST+=("${bk}")
  done < <(find "${DEST_ROOT}" -maxdepth 1 -name ".${BUNDLE_NAME}.backup.*" -print0 2>/dev/null)

  if [[ "${#BACKUP_LIST[@]}" -gt 1 ]]; then
    echo "[ERROR] Multiple pending backup directories found under ${DEST_ROOT}. Inspect and resolve manually before continuing." >&2
    printf '  - %s\n' "${BACKUP_LIST[@]}" >&2
    exit 1
  elif [[ "${#BACKUP_LIST[@]}" -eq 1 ]]; then
    PENDING_BACKUP_FOUND="${BACKUP_LIST[0]}"
  classify_pending
    if [[ "${bk_class}" != "VALID_HYDRA" ]]; then
      echo "[ERROR] Pending backup is not a recognized HYDRA bundle (${bk_class}); refusing to modify: ${PENDING_BACKUP_FOUND}" >&2
      exit 1
    fi
    target_pre_class="$(classify_hydra_bundle "${TARGET_BUNDLE}")"
    if [[ "${target_pre_class}" == "MISSING" ]]; then
      PENDING_RECOVERY_NEEDED=1
      if [[ "${DRY_RUN}" -eq 0 ]]; then
        echo "[${PRODUCT_NAME}] Detected interrupted update backup; recovering previous bundle from ${PENDING_BACKUP_FOUND}..."
        mv -T -- "${PENDING_BACKUP_FOUND}" "${TARGET_BUNDLE}"
      if [[ -n "$pending_stage" ]]; then rm -rf -- "$pending_stage"; fi
        rm -f "${TXN_FILE}"
        PENDING_BACKUP_FOUND=""
      fi
    elif [[ "${target_pre_class}" == "VALID_HYDRA" && "$promoted" -eq 1 ]]; then
      if [[ "${DRY_RUN}" -eq 0 ]]; then
        echo "[${PRODUCT_NAME}] Cleaning verified leftover backup from previously committed update: ${PENDING_BACKUP_FOUND}"
        rm -rf "${PENDING_BACKUP_FOUND}"
        rm -f "${TXN_FILE}"
        PENDING_BACKUP_FOUND=""
      fi
    else
      echo "[ERROR] Ambiguous pending backup detected alongside existing target (${target_pre_class})." >&2
      echo "  Target : ${TARGET_BUNDLE}" >&2
      echo "  Backup : ${PENDING_BACKUP_FOUND}" >&2
      echo "  Inspect both directories and move the unwanted copy aside before retrying." >&2
      exit 1
    fi
  elif [[ -f "${TXN_FILE}" && "${DRY_RUN}" -eq 0 ]]; then
    rm -f "${TXN_FILE}"
  fi
fi

# Verify target path identity (under lock, after recovery)
target_class="$(classify_hydra_bundle "${TARGET_BUNDLE}")"
case "${target_class}" in
  MISSING|VALID_HYDRA)
    ;;
  SYMLINK)
    echo "[ERROR] Target bundle path is a symlink; refusing to overwrite: '${TARGET_BUNDLE}'." >&2
    exit 1
    ;;
  NOT_DIR)
    echo "[ERROR] Target bundle path exists and is not a directory: '${TARGET_BUNDLE}'." >&2
    exit 1
    ;;
  UNRECOGNIZED|AMBIGUOUS:*)
    echo "[ERROR] Existing path at target is not a clean recognized HYDRA installation (${target_class})." >&2
    echo "        Move it aside manually to preserve unknown files before continuing: ${TARGET_BUNDLE}" >&2
    exit 1
    ;;
esac

# Validate any legacy alpha installation(s)
LEGACY_TO_MIGRATE=()
if [[ "${#LEGACY_CANDIDATES[@]}" -gt 0 ]]; then
  for legacy in "${LEGACY_CANDIDATES[@]}"; do
    check_legacy_path "$legacy"
    leg_class="$(classify_hydra_bundle "${legacy}")"
    if [[ "${leg_class}" != "VALID_HYDRA" ]]; then
      echo "[ERROR] Detected path at legacy alpha location that is NOT a clean recognized HYDRA bundle (${leg_class}):" >&2
      echo "        ${legacy}" >&2
      echo "        Refusing automatic removal to protect unknown/unrecognized files." >&2
      echo "        Inspect and move or remove it manually before installing to avoid duplicate or conflicting bundles." >&2
      exit 1
    fi
    LEGACY_TO_MIGRATE+=("${legacy}")
  done
fi

if [[ "${#LEGACY_TO_MIGRATE[@]}" -gt 0 ]]; then
  echo "[${PRODUCT_NAME}] Detected verified legacy alpha HYDRA installation(s):"
  for legacy in "${LEGACY_TO_MIGRATE[@]}"; do
    echo "  - ${legacy}"
  done
  if [[ "${DRY_RUN}" -eq 0 && "${MIGRATE_LEGACY}" -eq 0 ]]; then
    if [[ "${NON_INTERACTIVE}" -eq 0 && -t 0 ]]; then
      echo ""
      echo "Keeping both the legacy bundle and '${TARGET_BUNDLE}' leaves duplicate HYDRA FUIDs for DAW scans."
      read -r -p "Safely migrate and remove the verified legacy bundle(s) after install succeeds? [y/N] " reply
      case "${reply}" in
        y|Y|yes|YES)
          MIGRATE_LEGACY=1
          ;;
        *)
          echo "[ERROR] Legacy alpha installation still present. Re-run with --migrate-legacy or remove it manually:" >&2
          for legacy in "${LEGACY_TO_MIGRATE[@]}"; do
            echo "  rm -rf \"${legacy}\"" >&2
          done
          exit 1
          ;;
      esac
    else
      echo "[ERROR] Refusing to install while legacy alpha HYDRA bundle(s) remain (would create duplicate FUIDs in DAWs)." >&2
      echo "        Re-run with --migrate-legacy to migrate and remove the verified legacy copy safely, or remove it manually first." >&2
      exit 1
    fi
  fi
fi

if [[ "${DRY_RUN}" -eq 1 ]]; then
  echo "[DRY-RUN] Product:           ${VENDOR_DIR_NAME} ${PRODUCT_NAME} (${PRODUCT_VERSION})"
  echo "[DRY-RUN] Source bundle:     ${SOURCE_BUNDLE}"
  echo "[DRY-RUN] Target directory:  ${DEST_ROOT}"
  echo "[DRY-RUN] Target bundle:     ${TARGET_BUNDLE}"
  if [[ "${PENDING_RECOVERY_NEEDED}" -eq 1 ]]; then
    echo "[DRY-RUN] Pending backup:    Would recover interrupted backup '${PENDING_BACKUP_FOUND}' before updating."
  fi
  if [[ "${target_class}" == "VALID_HYDRA" ]]; then
    echo "[DRY-RUN] Existing install:  Verified HYDRA bundle; will be updated cleanly (no duplicate bundle)."
  else
    echo "[DRY-RUN] Existing install:  None (clean install)."
  fi
  if [[ "${#LEGACY_TO_MIGRATE[@]}" -gt 0 ]]; then
    if [[ "${MIGRATE_LEGACY}" -eq 1 ]]; then
      echo "[DRY-RUN] Legacy migration:  Will safely migrate and remove verified legacy bundle(s):"
    else
      echo "[DRY-RUN] Legacy detected:   Verified legacy bundle(s) found (pass --migrate-legacy to migrate):"
    fi
    for legacy in "${LEGACY_TO_MIGRATE[@]}"; do
      echo "[DRY-RUN]                    - ${legacy}"
    done
  fi
  echo "[DRY-RUN] User data kept:    ${USER_DATA_DIR}"
  echo "[DRY-RUN] No files were modified."
  exit 0
fi

mkdir -p "${DEST_ROOT}"

# Transactional staging, replacement, and legacy migration with rollback trap
TMP_STAGE="$(mktemp -d "${DEST_ROOT}/.${BUNDLE_NAME}.staging.XXXXXX")"
BACKUP_OLD=""
MIGRATED_LEGACY_ORIGS=()
MIGRATED_LEGACY_BACKUPS=()

cleanup() {
  local rc=$?
  # Restore target bundle if a non-atomic fallback failed while target was vacant
  if [[ -n "${BACKUP_OLD}" && -d "${BACKUP_OLD}" && ! -e "${TARGET_BUNDLE}" && ! -L "${TARGET_BUNDLE}" ]]; then
    if mv -T -- "${BACKUP_OLD}" "${TARGET_BUNDLE}"; then
      rm -f "${TXN_FILE}"
      echo "[${PRODUCT_NAME}] Rolled back and restored previous HYDRA bundle." >&2
    else
      echo "[ERROR] Rollback failed! Recover HYDRA manually from: ${BACKUP_OLD}" >&2
    fi
  fi
  # Restore any legacy bundles that were moved aside if install did not complete
  if [[ "${rc}" -ne 0 && "${#MIGRATED_LEGACY_BACKUPS[@]}" -gt 0 ]]; then
    local idx
    for (( idx=0; idx<${#MIGRATED_LEGACY_BACKUPS[@]}; idx++ )); do
      local orig="${MIGRATED_LEGACY_ORIGS[$idx]}"
      local bak="${MIGRATED_LEGACY_BACKUPS[$idx]}"
      if [[ -n "${bak}" && -d "${bak}" && ! -e "${orig}" && ! -L "${orig}" ]]; then
        mv -T -- "${bak}" "${orig}" || echo "[ERROR] Restore legacy bundle manually from: ${bak}" >&2
      fi
    done
  fi
  if [[ -n "${TMP_STAGE}" && -d "${TMP_STAGE}" ]]; then
    rm -rf "${TMP_STAGE}"
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

# Copy source bundle to same-filesystem staging directory and validate completely BEFORE swapping
cp -a "${SOURCE_BUNDLE}/." "${TMP_STAGE}/"
staged_class="$(classify_hydra_bundle "${TMP_STAGE}")"
if [[ "${staged_class}" != "VALID_HYDRA" ]]; then
  echo "[ERROR] Staged bundle failed post-copy integrity verification (${staged_class})." >&2
  exit 1
fi

# Optional test hook (strictly for isolated failure-injection testing)
if [[ -n "${HYDRA_TEST_HOOK_AFTER_STAGE:-}" && -x "${HYDRA_TEST_HOOK_AFTER_STAGE}" ]]; then
  "${HYDRA_TEST_HOOK_AFTER_STAGE}" "${TMP_STAGE}" "${TARGET_BUNDLE}"
fi

SWAP_METHOD="clean-rename"
if [[ -d "${TARGET_BUNDLE}" ]]; then
  echo "[${PRODUCT_NAME}] Updating existing installation at: ${TARGET_BUNDLE}"
  set +e
  try_atomic_exchange "${TMP_STAGE}" "${TARGET_BUNDLE}"
  ex_rc=$?
  set -e

  if [[ "${ex_rc}" -eq 0 ]]; then
    SWAP_METHOD="renameat2(RENAME_EXCHANGE)"
    # Now TARGET_BUNDLE holds the new bundle and TMP_STAGE holds the old bundle.
    post_class="$(classify_hydra_bundle "${TARGET_BUNDLE}")"
    if [[ "${post_class}" != "VALID_HYDRA" ]]; then
      echo "[ERROR] Post-swap validation failed (${post_class}); swapping back atomically." >&2
      if ! try_atomic_exchange "$TMP_STAGE" "$TARGET_BUNDLE"; then
        echo "[ERROR] Previous bundle retained at $TMP_STAGE for manual recovery." >&2
        TMP_STAGE=""
      fi
      exit 1
    fi
    rm -rf "${TMP_STAGE}"
    TMP_STAGE=""
  elif [[ "${ex_rc}" -eq 2 ]]; then
    SWAP_METHOD="journaled-backup-replace"
    echo "[${PRODUCT_NAME}] Note: atomic renameat2(RENAME_EXCHANGE) unavailable; using journaled backup-and-replace with crash recovery."
    BACKUP_OLD="${PENDING_BACKUP}"
    stage_id="$(stat -c '%d:%i' -- "$TMP_STAGE")"
    backup_id="$(stat -c '%d:%i' -- "$TARGET_BUNDLE")"
    stage_name="${TMP_STAGE##*/}"
    write_transaction() {
      local journal
      journal="$(mktemp "$TXN_FILE.XXXXXX")"
      printf 'STATE=%s\nBACKUP=%s\nBACKUP_ID=%s\nPID=%s\nSTAGE=%s\nSTAGE_ID=%s\n' \
        "$1" "${BACKUP_OLD##*/}" "$backup_id" "$$" "$stage_name" "$stage_id" > "$journal"
      mv -T -- "$journal" "$TXN_FILE"
    }
    write_transaction MOVED_OLD

    mv -T -- "${TARGET_BUNDLE}" "${BACKUP_OLD}"

    if [[ -n "${HYDRA_TEST_HOOK_AFTER_BACKUP:-}" && -x "${HYDRA_TEST_HOOK_AFTER_BACKUP}" ]]; then
      "${HYDRA_TEST_HOOK_AFTER_BACKUP}" "${BACKUP_OLD}" "${TMP_STAGE}" "${TARGET_BUNDLE}"
    fi

    if mv -T -- "${TMP_STAGE}" "${TARGET_BUNDLE}"; then
      TMP_STAGE=""
      post_class="$(classify_hydra_bundle "${TARGET_BUNDLE}")"
      if [[ "${post_class}" != "VALID_HYDRA" ]]; then
        echo "[ERROR] Post-update validation failed (${post_class}); rolling back." >&2
        rm -rf "${TARGET_BUNDLE}"
        exit 1
      fi
    write_transaction COMMITTED
      rm -rf "${BACKUP_OLD}"
      BACKUP_OLD=""
      rm -f "${TXN_FILE}"
    else
      echo "[ERROR] Failed to move staged bundle into place; rolling back previous bundle." >&2
      exit 1
    fi
  else
    echo "[ERROR] Atomic exchange failed unexpectedly (rc=${ex_rc})." >&2
    exit 1
  fi
else
  echo "[${PRODUCT_NAME}] Installing cleanly to: ${TARGET_BUNDLE}"
  mv -T -- "${TMP_STAGE}" "${TARGET_BUNDLE}"
  TMP_STAGE=""
fi

# Final post-install verification (binary, FUIDs, bundled fonts & licenses)
final_class="$(classify_hydra_bundle "${TARGET_BUNDLE}")"
if [[ "${final_class}" != "VALID_HYDRA" ]]; then
  echo "[ERROR] Final post-install verification failed (${final_class}): ${TARGET_BUNDLE}" >&2
  exit 1
fi
for lic_file in "${SOURCE_BUNDLE}/Contents/Resources/licenses/"*.txt; do
  [[ -f "${lic_file}" ]] || continue
  base_lic="$(basename "${lic_file}")"
  if [[ ! -f "${TARGET_BUNDLE}/Contents/Resources/licenses/${base_lic}" ]]; then
    echo "[ERROR] Post-install check failed: missing license file ${base_lic} in ${TARGET_BUNDLE}" >&2
    exit 1
  fi
done

# Only retire the legacy copy after the replacement is verified.
if [[ "${#LEGACY_TO_MIGRATE[@]}" -gt 0 && "${MIGRATE_LEGACY}" -eq 1 ]]; then
  for legacy in "${LEGACY_TO_MIGRATE[@]}"; do
    check_legacy_path "$legacy"
    [[ "$(classify_hydra_bundle "$legacy")" == VALID_HYDRA ]] || exit 1
    leg_dir="$(dirname "${legacy}")"
    leg_bak="$(mktemp -d "${leg_dir}/.${BUNDLE_NAME}.legacy-migrating.XXXXXX")"
    rmdir "${leg_bak}"
    MIGRATED_LEGACY_ORIGS+=("${legacy}")
    MIGRATED_LEGACY_BACKUPS+=("${leg_bak}")
    mv -T -- "${legacy}" "${leg_bak}"
  done
fi
if [[ "${#MIGRATED_LEGACY_BACKUPS[@]}" -gt 0 ]]; then
  for idx in "${!MIGRATED_LEGACY_BACKUPS[@]}"; do
    rm -rf "${MIGRATED_LEGACY_BACKUPS[$idx]}"
    echo "[${PRODUCT_NAME}] Migrated and removed legacy alpha installation: ${MIGRATED_LEGACY_ORIGS[$idx]}"
    MIGRATED_LEGACY_BACKUPS[$idx]=""
  done
fi

echo ""
echo "[${PRODUCT_NAME}] Installation complete (${SWAP_METHOD})."
echo "  Installed bundle : ${TARGET_BUNDLE}"
echo "  User presets/prefs preserved at: ${USER_DATA_DIR}"
echo "  Next step: Rescan VST3 plugins in your DAW (REAPER, Bitwig Studio, Ardour)."
