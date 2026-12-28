# Ultrapowers Installation & Configuration

This guide covers installation across supported harnesses and configuration.

## Quick Install

### Claude Code (via Marketplace)

```bash
/plugin marketplace add ennio-datatide/ultrapowers
/plugin install ultrapowers@ultrapowers
```

### Claude Code (from source)

```bash
git clone https://github.com/ennio-datatide/ultrapowers ~/.claude/plugins/ultrapowers
```

### Other Harnesses

See `README.md` "Other Harnesses" section for Cursor, Copilot CLI, Codex, OpenCode, and Gemini CLI instructions.

## What Runs by Itself

- **At the start of a session** a short text tells Claude how to use the skills, to finish a request in one go, and to ask before anything reaches people.
- **Before something is published, sent or charged** Claude shows it and asks once. See "Publishing" in the README.
- **With Codex as well** (macOS), Codex checks plans and finished work. See "With Codex as well" in the README.

`jq` must be installed (`brew install jq` on macOS, `apt install jq` on Debian/Ubuntu).

## Advisor Pattern (sonnet/haiku sessions)

When your session runs on sonnet or haiku, ultrapowers automatically:

1. Injects an "advisor timing" directive at SessionStart instructing you to consult an `advisor` agent (opus) at strategic moments — after orientation, on difficulty, before declaring done.
2. Ships an `advisor` agent definition (`agents/advisor.md`) that runs on opus with read-only tools.
3. Documents the brief format and reconcile-call pattern in `skills/consulting-the-advisor/SKILL.md`.

This replicates Anthropic's [advisor tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool) using Claude Code subagents — no SDK code required.

### Configuration

Edit `.claude/ultrapowers-preferences.json`:

```json
{
  "advisor": {
    "version": 1,
    "enabled": true,
    "model": "opus"
  }
}
```

| Field | Effect |
|---|---|
| `enabled: false` | Disable advisor for this project (skips directive injection + skill consultation) |
| `model` | Model passed to the advisor subagent. Defaults to `opus`. Anything below opus defeats the pattern |

### When advisor activates

- Main session runs on sonnet or haiku → directive injected, executor calls advisor at strategic moments
- Main session runs on opus → directive NOT injected (executor is already advisor-class)
- `implement` controller on sonnet/haiku → controller dispatches advisor at ticket boundaries
- `implement` controller on opus → skipped (controller already advisor-class)
- Implementer subagents in SDD → never dispatch advisor (harness prohibits sub-subagent dispatch); surface concerns via DONE_WITH_CONCERNS instead

### Latency note

Subagent dispatch adds ~5–15 seconds per advisor call (vs the API-native advisor's ~1–2s server-side sub-inference). Worth it on multi-minute tasks; skip on sub-minute work via `advisor.enabled: false`.

### Workflow Preferences

The full `.claude/ultrapowers-preferences.json` schema:

```json
{
  "autoCommit": true,
  "autoPush": true,
  "commitDesignDocs": false,
  "suggestSiblingPacks": {
    "dev": true,
    "business": true
  },
  "advisor": {
    "version": 1,
    "enabled": true,
    "model": "opus"
  }
}
```

| Field | Effect |
|---|---|
| `autoCommit` | Commit autonomously as tasks complete (default: ON) |
| `autoPush` | Push to remote after commits (default: ON) |
| `commitDesignDocs` | Include design specs in git commits (default: OFF — design docs stay local) |
| `suggestSiblingPacks.dev` | Suggest installing `ultrapowers-dev` when relevant and missing |
| `suggestSiblingPacks.business` | Suggest installing `ultrapowers-business` when relevant and missing |

### Troubleshooting

If a hook of the skills breaks, you get plain Claude behaviour, not a broken session. The checks before publishing are the exception: when they fail, nothing goes out.
