#!/usr/bin/env bash
# open-window.sh: opens a Terminal window (macOS) for the few things only the user can type.
# Claude Code runs this; the user types a password or a key in the window that opens, and no command.
# Usage: open-window.sh secret [--unattended] <service> <VAR_NAME>
#        open-window.sh homebrew
#        open-window.sh xcode-license
#
# The window belongs to the user: nothing typed in it comes back to the conversation.
# Only these three jobs exist, so this cannot be used to run something else there.

set -euo pipefail

# Many keys are made of the same characters as a name. A long unbroken piece, or the start that some services give their keys, is not a name.
like_a_key() { [[ $1 =~ ^(sk|pk|rk|gh[opsu]|xox[a-z])[-_] ]] || [[ $1 =~ [A-Za-z0-9]{16,} ]] || { [[ $1 =~ [A-Za-z0-9]{12,} ]] && [[ ${BASH_REMATCH[0]} =~ [0-9] ]]; }; }

job=${1:-}
[ $# -eq 0 ] || shift
case "$job" in
  secret)
    flag=''
    if [ "${1:-}" = "--unattended" ]; then flag='--unattended '; shift; fi
    # Checked here too, so that nothing but two plain names ever gets into the window's script.
    if [ $# -ne 2 ] || ! [[ $1 =~ ^[a-z0-9][a-z0-9_-]*$ ]] || ! [[ $2 =~ ^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$ ]]; then
      echo "Usage: open-window.sh secret [--unattended] <service> <VAR_NAME>. Names only, never the value. The second has two parts or more, like RESEND_API_KEY." >&2
      exit 2
    fi
    if like_a_key "$1" || like_a_key "$2"; then
      echo "That looks like a key itself, not a name. If it is one, treat it as exposed: create a new one at the service." >&2
      exit 2
    fi
    run="\"\$HOME/.claude/tools/add-secret.sh\" $flag$1 $2"
    ;;
  homebrew)
    run='/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
for brew in /opt/homebrew/bin/brew /usr/local/bin/brew; do
  [ -x "$brew" ] || continue
  line="eval \"\$($brew shellenv)\""
  grep -qsF "$line" "$HOME/.zprofile" || printf "\n%s\n" "$line" >> "$HOME/.zprofile"
  break
done'
    ;;
  xcode-license) run='sudo xcodebuild -license accept' ;;
  *)
    echo "Usage: open-window.sh secret [--unattended] <service> <VAR_NAME> | homebrew | xcode-license" >&2
    exit 2
    ;;
esac

dir=$(mktemp -d "${TMPDIR:-/tmp}/claude-window.XXXXXX")
file="$dir/Claude setup.command"
printf '#!/bin/bash\nrm -f "$0"; rmdir "$(dirname "$0")"\nunset CLAUDECODE\nclear\n%s\necho\necho "You can close this window and go back to Claude."\n' "$run" > "$file"
chmod 700 "$file"
# A Terminal that was not running yet takes over what is set here, so the marks of Claude Code stay out of it.
for v in ${!CLAUDE*}; do unset "$v"; done
open -a Terminal "$file"
echo "The window is open. The user types in it; wait until they say it is done."
