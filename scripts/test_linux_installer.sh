#!/usr/bin/env bash
set -euo pipefail

# Automated isolated test for the Linux VST3 distribution tarball, install.sh,
# and uninstall.sh. Uses exclusively disposable temporary directories and
# fictitious test data — never touches real user directories.
#
# Covers:
#   - Path safety, symlinks, dry-run, unrecognized & ambiguous directories
#   - Clean install, Steinberg validator, atomic renameat2 exchange, stale cleanup
#   - Staging failure, post-backup swap failure & rollback
#   - Abrupt SIGKILL interruption & recovery on next install and on uninstall
#   - Pending backup refusal when ambiguous or uncommitted alongside live bundle
#   - Concurrent install+install and install+uninstall mutual exclusion (flock)
#   - Legacy alpha (~/.vst3/HYDRA.vst3) valid, invalid, ambiguous & symlink cases
#   - Custom --dest lifecycle, user data & sibling plugin preservation, idempotency

TAR_PATH=""
VALIDATOR_BIN=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tar)
      if [[ $# -lt 2 || -z "$2" ]]; then echo "Missing --tar value" >&2; exit 2; fi
      TAR_PATH="$2"; shift 2 ;;
    --validator)
      if [[ $# -lt 2 || -z "$2" ]]; then echo "Missing --validator value" >&2; exit 2; fi
      VALIDATOR_BIN="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "${TAR_PATH}" || ! -f "${TAR_PATH}" ]]; then
  echo "[LINUX-INSTALL-TEST] ERROR: --tar <path/to/Warehouse-HYDRA-...-Linux-x64.tar.gz> is required." >&2
  exit 2
fi
TAR_PATH="$(realpath "${TAR_PATH}")"
if [[ -n "${VALIDATOR_BIN}" ]]; then
  VALIDATOR_BIN="$(realpath "${VALIDATOR_BIN}")"
fi

SANDBOX="$(mktemp -d "/tmp/HYDRA Linux Install Sandbox XXXXXX")"
trap 'rm -rf "${SANDBOX}"' EXIT

LOCK_DIR="${SANDBOX}/locks with ' and \""
EXTRACT_DIR="${SANDBOX}/extracted package"
FAKE_HOME="${SANDBOX}/Fake Home Dir"
FAKE_XDG="${FAKE_HOME}/.local/share"
VENDOR_VST3_DIR="${FAKE_HOME}/.vst3/Warehouse Plugins"
TARGET_BUNDLE="${VENDOR_VST3_DIR}/HYDRA.vst3"
LEGACY_BUNDLE="${FAKE_HOME}/.vst3/HYDRA.vst3"
FAKE_PRESETS_DIR="${FAKE_XDG}/Warehouse Plugins/HYDRA/Presets"
FAKE_PREFS_FILE="${FAKE_XDG}/Warehouse Plugins/HYDRA/preferences.json"
FAKE_PRESET_FILE="${FAKE_PRESETS_DIR}/Beta Linux Preset.json"
SIBLING_PLUGIN="${VENDOR_VST3_DIR}/Duna.vst3/Contents/x86_64-linux/Duna.so"

mkdir -p "${LOCK_DIR}" "${EXTRACT_DIR}" "${FAKE_PRESETS_DIR}" "$(dirname "${SIBLING_PLUGIN}")"
chmod 700 "$LOCK_DIR"

PRESET_JSON='{"version":2,"name":"Beta Linux Preset","engineParams":{"delayTimeMs":420}}'
PREFS_JSON='{"version":1,"uiScalePercent":110,"mixLock":true,"tempoLock":false,"animationPaused":false}'
SIBLING_TXT='FICTITIOUS_WAREHOUSE_SIBLING_PLUGIN'

printf '%s\n' "${PRESET_JSON}" > "${FAKE_PRESET_FILE}"
printf '%s\n' "${PREFS_JSON}" > "${FAKE_PREFS_FILE}"
printf '%s\n' "${SIBLING_TXT}" > "${SIBLING_PLUGIN}"

tar -xzf "${TAR_PATH}" -C "${EXTRACT_DIR}"

run_inst() {
  HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" HYDRA_INSTALL_LOCK_DIR="${LOCK_DIR}" \
    bash "${EXTRACT_DIR}/install.sh" "$@"
}

run_uninst() {
  HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" HYDRA_INSTALL_LOCK_DIR="${LOCK_DIR}" \
    bash "${EXTRACT_DIR}/uninstall.sh" "$@"
}

assert_preserved() {
  [[ "$(cat "${FAKE_PRESET_FILE}")" == "${PRESET_JSON}" ]] || { echo "[FAIL] User preset altered!" >&2; exit 1; }
  [[ "$(cat "${FAKE_PREFS_FILE}")" == "${PREFS_JSON}" ]] || { echo "[FAIL] User prefs altered!" >&2; exit 1; }
  [[ "$(cat "${SIBLING_PLUGIN}")" == "${SIBLING_TXT}" ]] || { echo "[FAIL] Sibling plugin altered!" >&2; exit 1; }
}

echo "[LINUX-INSTALL-TEST] 1. Verifying invalid & symlink destinations are refused..."
if run_inst --dest "relative/path" >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted relative destination" >&2; exit 1
fi
if run_inst --dest "/tmp/../tmp/bad" >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted '..' traversal" >&2; exit 1
fi
if run_inst --dest "/" >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted root '/'" >&2; exit 1
fi

SYMLINK_DEST="${SANDBOX}/sym_dest"
ln -s "${VENDOR_VST3_DIR}" "${SYMLINK_DEST}"
if run_inst --dest "${SYMLINK_DEST}" >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted symlinked destination" >&2; exit 1
fi
if run_uninst --dest "${SYMLINK_DEST}" >/dev/null 2>&1; then
  echo "[FAIL] uninstall.sh accepted symlinked destination" >&2; exit 1
fi

mkdir -p "${SANDBOX}/sym_target_real"
ln -s "${SANDBOX}/sym_target_real" "${TARGET_BUNDLE}"
if run_inst >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted symlinked target bundle" >&2; exit 1
fi
if run_uninst >/dev/null 2>&1; then
  echo "[FAIL] uninstall.sh accepted symlinked target bundle" >&2; exit 1
fi
rm -f "${TARGET_BUNDLE}"

echo "[LINUX-INSTALL-TEST] 2. Verifying --dry-run modifies nothing..."
run_inst --dry-run
if [[ -e "${TARGET_BUNDLE}" ]]; then
  echo "[FAIL] --dry-run unexpectedly created ${TARGET_BUNDLE}" >&2; exit 1
fi

echo "[LINUX-INSTALL-TEST] 3. Verifying unrecognized & ambiguous target bundles are refused..."
# 3a. Foreign lookalike bundle
mkdir -p "${TARGET_BUNDLE}/Contents/Resources" "${TARGET_BUNDLE}/Contents/x86_64-linux"
echo keep > "${TARGET_BUNDLE}/notes.txt"
echo foreign > "${TARGET_BUNDLE}/Contents/x86_64-linux/HYDRA.so"
echo '{"CID":"foreign"}' > "${TARGET_BUNDLE}/Contents/Resources/moduleinfo.json"
for action in install uninstall; do
  if HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" HYDRA_INSTALL_LOCK_DIR="${LOCK_DIR}" \
     bash "${EXTRACT_DIR}/${action}.sh" >/dev/null 2>&1; then
    echo "[FAIL] ${action}.sh accepted an unrelated directory" >&2; exit 1
  fi
  grep -Fx keep "${TARGET_BUNDLE}/notes.txt" >/dev/null
done
rm -rf "${TARGET_BUNDLE}"

# 3b. Ambiguous bundle: genuine HYDRA files + unknown user file
cp -a "${EXTRACT_DIR}/HYDRA.vst3" "${TARGET_BUNDLE}"
echo "user-secret-data" > "${TARGET_BUNDLE}/my_notes.txt"
for action in install uninstall; do
  if HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" HYDRA_INSTALL_LOCK_DIR="${LOCK_DIR}" \
     bash "${EXTRACT_DIR}/${action}.sh" >/dev/null 2>&1; then
    echo "[FAIL] ${action}.sh accepted an ambiguous bundle containing unknown files" >&2; exit 1
  fi
  grep -Fx "user-secret-data" "${TARGET_BUNDLE}/my_notes.txt" >/dev/null
done
rm -rf "${TARGET_BUNDLE}"

# 3c. Bundle containing internal symlink
cp -a "${EXTRACT_DIR}/HYDRA.vst3" "${TARGET_BUNDLE}"
ln -s /etc/hosts "${TARGET_BUNDLE}/Contents/Resources/licenses/evil.txt"
for action in install uninstall; do
  if HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" HYDRA_INSTALL_LOCK_DIR="${LOCK_DIR}" \
     bash "${EXTRACT_DIR}/${action}.sh" >/dev/null 2>&1; then
    echo "[FAIL] ${action}.sh accepted a bundle containing an internal symlink" >&2; exit 1
  fi
done
rm -rf "${TARGET_BUNDLE}"

echo "[LINUX-INSTALL-TEST] 4. Verifying legacy alpha (~/.vst3/HYDRA.vst3) detection & safe migration..."
# 4a. Unrecognized legacy folder -> refused even with --migrate-legacy
mkdir -p "${LEGACY_BUNDLE}"
echo "foreign-alpha" > "${LEGACY_BUNDLE}/keep.txt"
if run_inst --non-interactive --migrate-legacy >/dev/null 2>&1; then
  echo "[FAIL] install.sh migrated an unrecognized legacy folder" >&2; exit 1
fi
grep -Fx "foreign-alpha" "${LEGACY_BUNDLE}/keep.txt" >/dev/null
rm -rf "${LEGACY_BUNDLE}"

# 4b. Ambiguous legacy folder (valid HYDRA + unknown file) -> refused even with --migrate-legacy
cp -a "${EXTRACT_DIR}/HYDRA.vst3" "${LEGACY_BUNDLE}"
echo "precious-unknown" > "${LEGACY_BUNDLE}/notes.txt"
if run_inst --non-interactive --migrate-legacy >/dev/null 2>&1; then
  echo "[FAIL] install.sh migrated an ambiguous legacy folder" >&2; exit 1
fi
grep -Fx "precious-unknown" "${LEGACY_BUNDLE}/notes.txt" >/dev/null
rm -rf "${LEGACY_BUNDLE}"

# 4c. Symlinked legacy folder -> refused even with --migrate-legacy
mkdir -p "${SANDBOX}/sym_legacy_real"
ln -s "${SANDBOX}/sym_legacy_real" "${LEGACY_BUNDLE}"
if run_inst --non-interactive --migrate-legacy >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted a symlinked legacy folder" >&2; exit 1
fi
rm -f "${LEGACY_BUNDLE}"

# A valid referent must never be classified or moved via the legacy link.
external="$SANDBOX/archive/HYDRA.vst3"
mkdir -p "$SANDBOX/archive"
cp -a "$EXTRACT_DIR/HYDRA.vst3" "$external"
ln -s "$external" "$LEGACY_BUNDLE"
if run_inst --non-interactive --migrate-legacy >/dev/null 2>&1; then
  echo "[FAIL] Followed a legacy link to an external plugin" >&2; exit 1
fi
test -L "$LEGACY_BUNDLE"
diff -qr "$external" "$EXTRACT_DIR/HYDRA.vst3"
test ! -e "$TARGET_BUNDLE"
unlink "$LEGACY_BUNDLE"
ln -s "$SANDBOX/nonexistent" "$LEGACY_BUNDLE"
if run_inst --non-interactive --migrate-legacy >/dev/null 2>&1; then
  echo "[FAIL] Accepted a dangling legacy link" >&2; exit 1
fi
test -L "$LEGACY_BUNDLE"
unlink "$LEGACY_BUNDLE"

# 4d. Valid legacy alpha bundle WITHOUT --migrate-legacy -> refused in non-interactive mode (prevents duplicate FUIDs)
cp -a "${EXTRACT_DIR}/HYDRA.vst3" "${LEGACY_BUNDLE}"
if run_inst --non-interactive >/dev/null 2>&1; then
  echo "[FAIL] install.sh installed alongside valid legacy alpha bundle without migration" >&2; exit 1
fi
test -d "${LEGACY_BUNDLE}"
test ! -e "${TARGET_BUNDLE}"

# 4e. Valid legacy alpha bundle WITH --migrate-legacy, but staging fails -> legacy bundle restored intact!
FAIL_STAGE_HOOK="${SANDBOX}/fail_stage_hook.sh"
cat > "${FAIL_STAGE_HOOK}" <<'EOF'
#!/usr/bin/env bash
exit 1
EOF
chmod +x "${FAIL_STAGE_HOOK}"
if HYDRA_TEST_HOOK_AFTER_STAGE="${FAIL_STAGE_HOOK}" run_inst --non-interactive --migrate-legacy >/dev/null 2>&1; then
  echo "[FAIL] Staging failure hook was ignored during legacy migration" >&2; exit 1
fi
test -d "${LEGACY_BUNDLE}/Contents/x86_64-linux"
test ! -e "${TARGET_BUNDLE}"

# 4f. Valid legacy alpha bundle WITH --migrate-legacy -> succeeds and removes legacy copy (no duplicate FUIDs)
run_inst --non-interactive --migrate-legacy
test ! -e "${LEGACY_BUNDLE}"
test -f "${TARGET_BUNDLE}/Contents/x86_64-linux/HYDRA.so"
test -f "${TARGET_BUNDLE}/Contents/Resources/Fonts/Barlow-Medium.ttf"
test -f "${TARGET_BUNDLE}/Contents/Resources/Fonts/IBMPlexMono-Bold.ttf"
assert_preserved

if [[ -n "${VALIDATOR_BIN}" && -x "${VALIDATOR_BIN}" ]]; then
  echo "[LINUX-INSTALL-TEST] 5. Running Steinberg validator on installed bundle..."
  (cd /tmp && xvfb-run -a -s "-screen 0 1920x1080x24 -noreset" "${VALIDATOR_BIN}" "${TARGET_BUNDLE}")
fi

echo "[LINUX-INSTALL-TEST] 6. Verifying failure during staging preserves existing installation..."
echo "SENTINEL_LICENSE_V1" > "${TARGET_BUNDLE}/Contents/Resources/licenses/SENTINEL-V1.txt"
if HYDRA_TEST_HOOK_AFTER_STAGE="${FAIL_STAGE_HOOK}" run_inst >/dev/null 2>&1; then
  echo "[FAIL] Staging failure was ignored" >&2; exit 1
fi
grep -Fx "SENTINEL_LICENSE_V1" "${TARGET_BUNDLE}/Contents/Resources/licenses/SENTINEL-V1.txt" >/dev/null
# Confirm zero leftover staging dirs
[[ -z "$(find "${VENDOR_VST3_DIR}" -maxdepth 1 -name '.HYDRA.vst3.staging.*')" ]] || {
  echo "[FAIL] Leftover staging directory after staging failure" >&2; exit 1;
}

echo "[LINUX-INSTALL-TEST] 7. Verifying fallback post-backup swap failure rolls back cleanly..."
mkdir -p "${SANDBOX}/bin"
cat > "${SANDBOX}/bin/mv" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do [[ "$arg" == */.HYDRA.vst3.staging.* ]] && exit 1; done
exec /bin/mv "$@"
EOF
chmod +x "${SANDBOX}/bin/mv"
if HYDRA_INSTALL_DISABLE_ATOMIC_EXCHANGE=1 PATH="${SANDBOX}/bin:${PATH}" run_inst >/dev/null 2>&1; then
  echo "[FAIL] Swap failure was ignored in fallback path" >&2; exit 1
fi
grep -Fx "SENTINEL_LICENSE_V1" "${TARGET_BUNDLE}/Contents/Resources/licenses/SENTINEL-V1.txt" >/dev/null
cmp "${TARGET_BUNDLE}/Contents/x86_64-linux/HYDRA.so" "${EXTRACT_DIR}/HYDRA.vst3/Contents/x86_64-linux/HYDRA.so"

echo "[LINUX-INSTALL-TEST] 8. Verifying abrupt SIGKILL interruption & recovery on next install..."
KILL_AFTER_BACKUP_HOOK="${SANDBOX}/kill_after_backup.sh"
cat > "${KILL_AFTER_BACKUP_HOOK}" <<'EOF'
#!/usr/bin/env bash
kill -9 "${PPID}"
EOF
chmod +x "${KILL_AFTER_BACKUP_HOOK}"
set +e
HYDRA_INSTALL_DISABLE_ATOMIC_EXCHANGE=1 HYDRA_TEST_HOOK_AFTER_BACKUP="${KILL_AFTER_BACKUP_HOOK}" \
  run_inst >/dev/null 2>&1
kill_rc=$?
set -e
[[ "${kill_rc}" -ne 0 ]] || { echo "[FAIL] Expected SIGKILL to abort installer" >&2; exit 1; }
# Target is now vacant while pending backup holds the previous bundle
test ! -e "${TARGET_BUNDLE}"
test -d "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"
grep -Fx "SENTINEL_LICENSE_V1" "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending/Contents/Resources/licenses/SENTINEL-V1.txt" >/dev/null

# Dry-run detects the pending backup without modifying disk
run_inst --dry-run | grep -q "Would recover interrupted backup"
test ! -e "${TARGET_BUNDLE}"

# A directory with the same prefix, even a valid plugin copy with a
# six-character suffix, is not the interrupted installer's workspace.
foreign_stage="$VENDOR_VST3_DIR/.HYDRA.vst3.staging.personal"
foreign_copy="$VENDOR_VST3_DIR/.HYDRA.vst3.staging.ABC123"
mkdir "$foreign_stage"
echo keep > "$foreign_stage/notes.txt"
cp -a "$EXTRACT_DIR/HYDRA.vst3" "$foreign_copy"
assert_stages_preserved() {
  grep -Fx keep "$foreign_stage/notes.txt" >/dev/null
  diff -qr "$EXTRACT_DIR/HYDRA.vst3" "$foreign_copy"
  test "$(find "$VENDOR_VST3_DIR" -maxdepth 1 -name '.HYDRA.vst3.staging.*' | wc -l)" -eq 2
}

# Next real install recovers the interrupted backup and updates cleanly (stale sentinel removed)
run_inst
assert_stages_preserved
test -d "${TARGET_BUNDLE}"
test ! -e "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"
test ! -e "${TARGET_BUNDLE}/Contents/Resources/licenses/SENTINEL-V1.txt"

echo "[LINUX-INSTALL-TEST] 9. Verifying SIGKILL interruption followed by uninstall.sh cleans pending backup..."
set +e
HYDRA_INSTALL_DISABLE_ATOMIC_EXCHANGE=1 HYDRA_TEST_HOOK_AFTER_BACKUP="${KILL_AFTER_BACKUP_HOOK}" \
  run_inst >/dev/null 2>&1
set -e
test ! -e "${TARGET_BUNDLE}"
test -d "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"
run_uninst
test ! -e "${TARGET_BUNDLE}"
test ! -e "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"
assert_preserved

assert_stages_preserved
mv "$foreign_stage" "$SANDBOX/kept-notes"
mv "$foreign_copy" "$SANDBOX/kept-copy"

# Re-install cleanly for remaining tests
run_inst

echo "[LINUX-INSTALL-TEST] 10. Verifying ambiguous pending backup is refused by both install & uninstall..."
# Create both live bundle and an uncommitted pending backup (no COMMITTED txn)
cp -a "${TARGET_BUNDLE}" "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"
if run_inst >/dev/null 2>&1; then
  echo "[FAIL] install.sh overwrote uncommitted pending backup alongside live bundle" >&2; exit 1
fi
if run_uninst >/dev/null 2>&1; then
  echo "[FAIL] uninstall.sh removed uncommitted pending backup alongside live bundle" >&2; exit 1
fi
test -d "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"
rm -rf "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"

pending="$VENDOR_VST3_DIR/.HYDRA.vst3.backup.pending"
journal="$VENDOR_VST3_DIR/.HYDRA.vst3.txn"
for state in MOVED_OLD COMMITTED; do
  cp -a "$TARGET_BUNDLE" "$pending"
  printf 'STATE=%s\nBACKUP=%s\nBACKUP_ID=%s\nSTAGE_ID=%s\n' "$state" "${pending##*/}" \
    "$(stat -c %d:%i "$pending")" "$(stat -c %d:%i "$TARGET_BUNDLE")" > "$journal"
  if [[ "$state" == COMMITTED ]]; then
    rm "$pending/Contents/x86_64-linux/HYDRA.so"
    touch "$pending/foreign"
    if run_uninst; then exit 1; fi
    test -f "$pending/foreign"
    rm "$pending/foreign"
    run_uninst
  fi
  run_inst
  test ! -e "$pending" && test ! -e "$journal" || exit 1
done
for file in "$LOCK_DIR"/*.lock; do
  mv "$file" "$file.orig"
  ln -s "$FAKE_PREFS_FILE" "$file"
done
if run_inst || run_uninst; then exit 1; fi
assert_preserved
for file in "$LOCK_DIR"/*.lock; do mv -T "$file.orig" "$file"; done

# Unrecognized pending backup (foreign file inside) must also be refused
mkdir -p "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"
echo "unknown-backup-data" > "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending/keep.txt"
if run_inst >/dev/null 2>&1; then
  echo "[FAIL] install.sh deleted unrecognized pending backup" >&2; exit 1
fi
if run_uninst >/dev/null 2>&1; then
  echo "[FAIL] uninstall.sh deleted unrecognized pending backup" >&2; exit 1
fi
grep -Fx "unknown-backup-data" "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending/keep.txt" >/dev/null
rm -rf "${VENDOR_VST3_DIR}/.HYDRA.vst3.backup.pending"

echo "[LINUX-INSTALL-TEST] 11. Verifying atomic exchange update & stale-file cleanup..."
echo "STALE_LICENSE" > "${TARGET_BUNDLE}/Contents/Resources/licenses/OBSOLETE-OLD-LICENSE.txt"
update_out="$(run_inst)"
echo "${update_out}" | grep -q "renameat2(RENAME_EXCHANGE)" || {
  echo "[WARN] renameat2(RENAME_EXCHANGE) not used in this environment; output: ${update_out}"
}
if [[ -e "${TARGET_BUNDLE}/Contents/Resources/licenses/OBSOLETE-OLD-LICENSE.txt" ]]; then
  echo "[FAIL] Obsolete file survived upgrade/reinstall" >&2; exit 1
fi

echo "[LINUX-INSTALL-TEST] 12. Verifying concurrency protection (install+install & install+uninstall)..."
SLOW_HOOK="${SANDBOX}/slow_stage_hook.sh"
READY_FLAG="${SANDBOX}/hook_ready"
cat > "${SLOW_HOOK}" <<EOF
#!/usr/bin/env bash
touch "${READY_FLAG}"
sleep 1.2
EOF
chmod +x "${SLOW_HOOK}"

# 12a. Fail-fast lock contention (--lock-timeout 0) while install holds lock
rm -f "${READY_FLAG}"
HYDRA_TEST_HOOK_AFTER_STAGE="${SLOW_HOOK}" run_inst >/dev/null 2>&1 &
pid_slow=$!
for _ in $(seq 1 50); do [[ -f "${READY_FLAG}" ]] && break; sleep 0.05; done
[[ -f "${READY_FLAG}" ]] || { echo "[FAIL] Slow hook did not start in time" >&2; wait "${pid_slow}" || true; exit 1; }

set +e
run_inst --lock-timeout 0 >/dev/null 2>&1
rc_contend_inst=$?
run_uninst --lock-timeout 0 >/dev/null 2>&1
rc_contend_uninst=$?
set -e
wait "${pid_slow}"
[[ "${rc_contend_inst}" -eq 75 ]] || { echo "[FAIL] Expected exit 75 on contended install, got ${rc_contend_inst}" >&2; exit 1; }
[[ "${rc_contend_uninst}" -eq 75 ]] || { echo "[FAIL] Expected exit 75 on contended uninstall, got ${rc_contend_uninst}" >&2; exit 1; }

# 12b. Two concurrent install.sh runs serialize cleanly and succeed
rm -f "${READY_FLAG}"
HYDRA_TEST_HOOK_AFTER_STAGE="${SLOW_HOOK}" run_inst >/dev/null 2>&1 &
pid1=$!
for _ in $(seq 1 50); do [[ -f "${READY_FLAG}" ]] && break; sleep 0.05; done
run_inst >/dev/null 2>&1 &
pid2=$!
wait "${pid1}"
wait "${pid2}"
test -f "${TARGET_BUNDLE}/Contents/x86_64-linux/HYDRA.so"

# 12c. Concurrent install.sh + uninstall.sh serialize cleanly (uninstall waits for install, then removes cleanly)
rm -f "${READY_FLAG}"
HYDRA_TEST_HOOK_AFTER_STAGE="${SLOW_HOOK}" run_inst >/dev/null 2>&1 &
pid_i=$!
for _ in $(seq 1 50); do [[ -f "${READY_FLAG}" ]] && break; sleep 0.05; done
run_uninst >/dev/null 2>&1 &
pid_u=$!
wait "${pid_i}"
wait "${pid_u}"
test ! -e "${TARGET_BUNDLE}"
assert_preserved

echo "[LINUX-INSTALL-TEST] 13. Verifying custom --dest install, update & uninstall isolation..."
CUSTOM_DEST="${SANDBOX}/Custom VST3 Dir/Warehouse Plugins"
CUSTOM_BUNDLE="${CUSTOM_DEST}/HYDRA.vst3"
run_inst --dest "${CUSTOM_DEST}"
test -f "${CUSTOM_BUNDLE}/Contents/x86_64-linux/HYDRA.so"
test ! -e "${TARGET_BUNDLE}"
# Update custom --dest
run_inst --dest "${CUSTOM_DEST}"
test -f "${CUSTOM_BUNDLE}/Contents/x86_64-linux/HYDRA.so"
# Uninstall default leaves custom intact
run_uninst
test -f "${CUSTOM_BUNDLE}/Contents/x86_64-linux/HYDRA.so"
# Uninstall custom --dest removes custom bundle and empty custom dir
run_uninst --dest "${CUSTOM_DEST}"
test ! -e "${CUSTOM_BUNDLE}"
test ! -e "${CUSTOM_DEST}"

echo "[LINUX-INSTALL-TEST] 14. Verifying default uninstall --dry-run, clean removal & idempotency..."
run_inst
run_uninst --dry-run
test -d "${TARGET_BUNDLE}"
run_uninst
test ! -e "${TARGET_BUNDLE}"
assert_preserved
# Second run is idempotent
run_uninst
assert_preserved

echo "[LINUX-INSTALL-TEST] ALL CHECKS PASSED."
