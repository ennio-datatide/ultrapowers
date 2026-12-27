#!/bin/bash
# Installs pair where Claude cannot edit it. Run with sudo.
#   sudo pair/lock-macos.sh install <repo> [--test "cmd"] | remove
set -euo pipefail
PREFIX=${PAIR_PREFIX:-}   # tests install under a temporary folder
[ -n "$PREFIX" ] || { [ "$(id -u)" = 0 ] && [ -n "${SUDO_USER:-}" ]; } || { echo "Run this with sudo." >&2; exit 1; }
SRC=$(cd "$(dirname "$0")" && pwd)
DEST="$PREFIX/Library/Application Support/Ultrapowers Pair"
POLICY="$PREFIX/Library/Application Support/ClaudeCode/managed-settings.d"
[ -n "$PREFIX" ] || export HOME=$(dscl . -read "/Users/$SUDO_USER" NFSHomeDirectory | awk '{print $2}')
export PAIR_CONFIG="$DEST/config.json"
NODE=${PAIR_NODE:-$(sudo -u "$SUDO_USER" /bin/zsh -lic 'whence -p node' 2>/dev/null | tail -1)}
[ -x "$NODE" ] || { echo "Node not found. Set PAIR_NODE=/path/to/node" >&2; exit 1; }
case "${1:-}" in
  install)
    shift; mkdir -p "$DEST" "$POLICY"; install -m 644 "$SRC/pair.mjs" "$DEST/pair.mjs"
    "$NODE" "$DEST/pair.mjs" enroll "$@"
    "$NODE" - "$NODE" "$DEST" > "$POLICY/ultrapowers-pair.json" <<'JS'
const [node, dest] = process.argv.slice(2), q = s => `'${s}'`
const command = `PATH=${q(node.replace(/\/node$/, ''))}:"$PATH" PAIR_CONFIG=${q(dest + '/config.json')} ${q(node)} ${q(dest + '/pair.mjs')} hook claude`
const on = (matcher, timeout, strict) => [{ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command, timeout, ...(strict ? { onFailure: 'block' } : {}) }] }]
console.log(JSON.stringify({ hooks: {
  UserPromptSubmit: on('', 60), PreToolUse: on('Edit|Write|NotebookEdit|Bash|Monitor|CronCreate|ScheduleWakeup|SendMessage', 900, true),
  PostToolUse: on('Write|Edit|Bash|AskUserQuestion', 900), PostToolUseFailure: on('Bash', 900), Stop: on('', 900) } }, null, 2))
JS
    chmod 644 "$POLICY/ultrapowers-pair.json"; echo "Active in new Claude Code sessions. Live log: ~/.ultrapowers/pair/log.md" ;;
  remove)
    "$NODE" -e 'const c=JSON.parse(require("fs").readFileSync(process.argv[1]));for(const r of c.repos)console.log(r.gitDir)' "$PAIR_CONFIG" | while read -r g; do "$NODE" "$DEST/pair.mjs" unenroll "$g"; done
    rm -f "$POLICY/ultrapowers-pair.json"; rm -f "$DEST/pair.mjs" "$DEST/config.json"; rmdir "$DEST"; echo "Removed." ;;
  *) sed -n 3p "$0"; exit 2 ;;
esac
