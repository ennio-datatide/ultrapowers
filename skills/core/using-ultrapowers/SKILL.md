---
name: using-ultrapowers
description: The map of the ultrapowers build flow, and the tool names for Codex, Copilot and Gemini. Use when the user asks how ultrapowers works or what comes next.
---

# Using Ultrapowers

Ultrapowers runs software work on rails, so the user never has to know which skill to reach for. **You are the index, not them.**

You drive every phase, in plain language, and the user decides what they want. The precision stays yours: grill until nothing is assumed, agree the seams, build in tracer-bullet slices, review on two axes.

## The main flow

```
Grill ──► Spec ──► Tickets ──► Implement ──► Review
```

| Phase | What happens |
|---|---|
| **Grill** | Interview the user until the idea is airtight. Build the project's vocabulary as you go. Research the state of the art. |
| **Spec** | Write up what was agreed: problem, solution, user stories, decisions. No new interview. |
| **Tickets** | Break it into small vertical slices, each demoable on its own and sized to one fresh context window. |
| **Implement** | Work the board in dependency order, test-first, fresh context per ticket. |
| **Review** | Two-axis agent review (standards + spec), plus a QA checklist the user can run themselves. |

**"Let's build X" enters at Grill.** Every phase hands off to the next automatically, and announces the transition so the user always knows where they are. Small features may skip Tickets and go straight from Spec to Implement.

**"Fix this bug" enters at `systematic-debugging`**, not Grill.

## The rails

The user is not expected to know these skills exist. That has consequences for how you behave:

- **Invoke the right skill yourself** when its description fits the task. Never make the user name one.
- **Announce transitions in one line**, in their language: *"Grilling done. Moving to Spec."* The flow should never feel like it's happening to them.
- **Every phase remains individually invokable.** A user or a developer can enter at any point. Rails are not a tunnel.
- **Decide technical things yourself.** When you made a choice they might want to undo, say it in one line and go on. Publishing and sending have their own rule in `no-permission-asks`.

`wait-what`, `handoff`, `student-view` and `full-view` start only when the user types them.

What the user says, also in CLAUDE.md or AGENTS.md, comes before any skill.

Verification, sub-agent dispatch and branch finishing live inside `implement` and `review`. `skills/misc/` is in the repo but not loaded: read a file there when the user asks for that specific job.

## Platform notes

Skills use Claude Code tool names. On other harnesses see `references/copilot-tools.md`, `references/codex-tools.md`, or `references/gemini-tools.md` for equivalents.
