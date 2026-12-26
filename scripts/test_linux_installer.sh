#!/usr/bin/env bash
set -euo pipefail

# Automated isolated test for the Linux VST3 distribution tarball, install.sh,
# and uninstall.sh. Uses exclusively disposable temporary directories and
# fictitious test data — never touches real user directories.

TAR_PATH=""
VALIDATOR_BIN=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --tar) TAR_PATH="$2"; shift 2 ;;
    --validator) VALIDATOR_BIN="$2"; shift 2 ;;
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

EXTRACT_DIR="${SANDBOX}/extracted package"
FAKE_HOME="${SANDBOX}/Fake Home Dir"
FAKE_XDG="${FAKE_HOME}/.local/share"
VENDOR_VST3_DIR="${FAKE_HOME}/.vst3/Warehouse Plugins"
TARGET_BUNDLE="${VENDOR_VST3_DIR}/HYDRA.vst3"
FAKE_PRESETS_DIR="${FAKE_XDG}/Warehouse Plugins/HYDRA/Presets"
FAKE_PREFS_FILE="${FAKE_XDG}/Warehouse Plugins/HYDRA/preferences.json"
FAKE_PRESET_FILE="${FAKE_PRESETS_DIR}/Beta Linux Preset.json"
SIBLING_PLUGIN="${VENDOR_VST3_DIR}/Duna.vst3/Contents/x86_64-linux/Duna.so"

mkdir -p "${EXTRACT_DIR}" "${FAKE_PRESETS_DIR}" "$(dirname "${SIBLING_PLUGIN}")"

cat > "${FAKE_PRESET_FILE}" <<'EOF'
{"version":2,"name":"Beta Linux Preset","engineParams":{"delayTimeMs":420}}
EOF
cat > "${FAKE_PREFS_FILE}" <<'EOF'
{"version":1,"uiScalePercent":110,"mixLock":true,"tempoLock":false,"animationPaused":false}
EOF
printf 'FICTITIOUS_SIBLING_PLUGIN\n' > "${SIBLING_PLUGIN}"

tar -xzf "${TAR_PATH}" -C "${EXTRACT_DIR}"

echo "[LINUX-INSTALL-TEST] 1. Verifying invalid destinations are refused..."
if HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/install.sh" --dest "relative/path" >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted relative destination" >&2; exit 1
fi
if HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/install.sh" --dest "/tmp/../tmp/bad" >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted '..' traversal" >&2; exit 1
fi
if HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/install.sh" --dest "/" >/dev/null 2>&1; then
  echo "[FAIL] install.sh accepted root '/'" >&2; exit 1
fi

echo "[LINUX-INSTALL-TEST] 2. Verifying --dry-run modifies nothing..."
HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/install.sh" --dry-run
if [[ -e "${TARGET_BUNDLE}" ]]; then
  echo "[FAIL] --dry-run unexpectedly created ${TARGET_BUNDLE}" >&2; exit 1
fi

# A same-name folder and a lookalike plugin must survive both commands.
mkdir -p "$TARGET_BUNDLE/Contents/Resources" "$TARGET_BUNDLE/Contents/x86_64-linux"
echo keep > "$TARGET_BUNDLE/notes.txt"
echo foreign > "$TARGET_BUNDLE/Contents/x86_64-linux/HYDRA.so"
echo '{"CID":"foreign"}' > "$TARGET_BUNDLE/Contents/Resources/moduleinfo.json"
for action in install uninstall; do
  if HOME="$FAKE_HOME" XDG_DATA_HOME="$FAKE_XDG" bash "$EXTRACT_DIR/$action.sh"; then
    echo "[FAIL] $action accepted an unrelated directory" >&2; exit 1
  fi
  grep -Fx keep "$TARGET_BUNDLE/notes.txt"
done
mv "$TARGET_BUNDLE" "$SANDBOX/foreign"

echo "[LINUX-INSTALL-TEST] 3. Verifying clean local install (path with spaces, no root)..."
HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/install.sh"
test -f "${TARGET_BUNDLE}/Contents/x86_64-linux/HYDRA.so"
test -f "${TARGET_BUNDLE}/Contents/Resources/Fonts/Barlow-Medium.ttf"
test -f "${TARGET_BUNDLE}/Contents/Resources/Fonts/IBMPlexMono-Bold.ttf"

if [[ -n "${VALIDATOR_BIN}" && -x "${VALIDATOR_BIN}" ]]; then
  echo "[LINUX-INSTALL-TEST] 4. Running Steinberg validator on installed bundle..."
  (cd /tmp && xvfb-run -a -s "-screen 0 1920x1080x24 -noreset" "${VALIDATOR_BIN}" "${TARGET_BUNDLE}")
fi

# Fail only the staged rename, after the original bundle has been moved.
mkdir "$SANDBOX/bin"
cat > "$SANDBOX/bin/mv" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do [[ "$arg" == */.HYDRA.vst3.staging.* ]] && exit 1; done
exec /bin/mv "$@"
EOF
chmod +x "$SANDBOX/bin/mv"
echo original > "$TARGET_BUNDLE/rollback.txt"
if HOME="$FAKE_HOME" XDG_DATA_HOME="$FAKE_XDG" PATH="$SANDBOX/bin:$PATH" bash "$EXTRACT_DIR/install.sh"; then
  echo "[FAIL] Swap failure was ignored" >&2; exit 1
fi
grep -Fx original "$TARGET_BUNDLE/rollback.txt"
cmp "$TARGET_BUNDLE/Contents/x86_64-linux/HYDRA.so" "$EXTRACT_DIR/HYDRA.vst3/Contents/x86_64-linux/HYDRA.so"

echo "[LINUX-INSTALL-TEST] 5. Verifying idempotent reinstall & stale-file cleanup on upgrade..."
touch "${TARGET_BUNDLE}/Contents/Resources/obsolete_marker.txt"
HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/install.sh"
if [[ -e "${TARGET_BUNDLE}/Contents/Resources/obsolete_marker.txt" ]]; then
  echo "[FAIL] Obsolete file survived upgrade/reinstall" >&2; exit 1
fi

echo "[LINUX-INSTALL-TEST] 6. Verifying uninstall.sh --dry-run leaves bundle intact..."
HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/uninstall.sh" --dry-run
test -d "${TARGET_BUNDLE}"

echo "[LINUX-INSTALL-TEST] 7. Verifying uninstall.sh removes ONLY HYDRA.vst3 and preserves presets/prefs/sibling..."
HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/uninstall.sh"
if [[ -e "${TARGET_BUNDLE}" ]]; then
  echo "[FAIL] HYDRA.vst3 still exists after uninstall" >&2; exit 1
fi
test -f "${FAKE_PRESET_FILE}"
test -f "${FAKE_PREFS_FILE}"
test -f "${SIBLING_PLUGIN}"

echo "[LINUX-INSTALL-TEST] 8. Verifying uninstall.sh idempotency on second run..."
HOME="${FAKE_HOME}" XDG_DATA_HOME="${FAKE_XDG}" bash "${EXTRACT_DIR}/uninstall.sh"

echo "[LINUX-INSTALL-TEST] ALL CHECKS PASSED."
