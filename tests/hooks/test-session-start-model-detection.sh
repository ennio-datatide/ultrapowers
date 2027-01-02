#!/usr/bin/env bash
# Tests that hooks/session-start conditionally injects the advisor-timing
# directive based on session model: present for sonnet/haiku, absent for opus.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
HOOK="$REPO_ROOT/hooks/session-start"
export CLAUDE_PLUGIN_ROOT="$REPO_ROOT"

TEST_HOME=$(mktemp -d)
trap 'rm -rf "$TEST_HOME"' EXIT

PASS=0
FAIL=0

run_case() {
    local name="$1"
    local model="$2"
    local expect="$3"  # "present" or "absent"

    local payload
    payload=$(jq -nc --arg m "$model" '{
        hook_event_name: "SessionStart",
        session_id: "test",
        cwd: "/tmp",
        source: "startup",
        model: $m,
        permission_mode: "acceptEdits",
        transcript_path: "/tmp/x"
    }')

    local output context
    output=$(echo "$payload" | bash "$HOOK" 2>/dev/null || true)
    context=$(echo "$output" | jq -r '.hookSpecificOutput.additionalContext // .additionalContext // .additional_context // ""' 2>/dev/null || echo "")

    local actual="absent"
    if echo "$context" | grep -q "You are running on a fast model"; then
        actual="present"
    fi

    if [ "$actual" = "$expect" ]; then
        echo "  PASS: $name"
        PASS=$((PASS + 1))
    else
        echo "  FAIL: $name (expected=$expect, actual=$actual)"
        FAIL=$((FAIL + 1))
    fi
}

echo "Test: sonnet/haiku models inject directive"
run_case "claude-sonnet-4-6" "claude-sonnet-4-6" "present"
run_case "claude-haiku-4-5-20251001" "claude-haiku-4-5-20251001" "present"
run_case "alias sonnet" "sonnet" "present"
run_case "alias haiku" "haiku" "present"

echo "Test: opus models skip directive"
run_case "claude-opus-4-7" "claude-opus-4-7" "absent"
run_case "alias opus" "opus" "absent"

echo "Test: missing/empty model skips directive (conservative default)"
run_case "empty model" "" "absent"

echo "Test: the text is short, asks before publishing, and names only skills that exist"
context=$(jq -nc '{hook_event_name: "SessionStart", source: "startup", model: "claude-opus-5-6"}' | ULTRAPOWERS_UPDATE_CHECK=0 HOME="$TEST_HOME" bash "$HOOK" | jq -r '.hookSpecificOutput.additionalContext')
check() { if "${@:2}"; then echo "  PASS: $1"; PASS=$((PASS + 1)); else echo "  FAIL: $1"; FAIL=$((FAIL + 1)); fi; }
has() { grep -qF -- "$1" <<< "$context"; }
check "asks before anything reaches people" has "Before anything reaches people outside or moves money"
check "under 300 words" [ "$(wc -w <<< "$context")" -lt 300 ]
check "no push to use every skill" bash -c '! grep -qE "1%|Banned" <<< "$1"' _ "$context"
for s in grill systematic-debugging no-permission-asks; do check "$s exists" bash -c 'grep -q "\"./skills/[a-z]*/$1\"" "$2/.claude-plugin/plugin.json"' _ "$s" "$REPO_ROOT"; done

echo "Test: every hook that is listed exists"
for h in $(jq -r '.. | .command? // empty' "$REPO_ROOT/hooks/hooks.json" | sed 's/.*run-hook.cmd" *//; s/ .*//' | sort -u); do check "$h" [ -x "$REPO_ROOT/hooks/$h" ]; done

echo ""
echo "Results: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
