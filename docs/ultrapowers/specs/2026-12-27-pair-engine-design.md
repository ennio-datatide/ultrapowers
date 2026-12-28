# Pair becomes the engine inside Ultrapowers

Agreed on 27 Dec 2026 between Claude (Opus 5.6) and Astra (GPT-6.3) after two rounds. Pair stops being a separate thing the user sees. Skills teach how to do the work; the controller (`pair/pair.mjs`) decides what is allowed.

## One flow, three setups

Grill, Spec, Tickets, Implement and Review look the same for everyone. Users never learn a second system.

| Role | Claude only | Codex only | Both |
|---|---|---|---|
| Talks to the user | Claude | Codex | the app in use |
| Second planner, spec check, code review | a fresh Claude | a fresh Codex | Astra |
| Design lead | Claude | Codex | Astra |
| Writes the code | Claude | Codex | Claude |

The second company is never switched on because it was detected. The user is asked once per computer, for a folder of projects or a single one, and the question says what is sent and that it uses that plan's quota. Default: nothing is sent. Withdrawing consent stops the next call.

## What code gates

1. An independent model checked this exact spec, then the user approved it.
2. A new visual direction has a recorded user choice.
3. An agent can push only a version of the code that an independent review approved, against this spec revision and with the tests passing.

Local commits are free. The first design gated every commit and had to follow claims, amended messages and partial approvals; three attempts to build with it stalled, so on the same day Claude and Astra replaced it. One exact version of the code (a git tree) is read, tested and approved, when a turn ends or when git refuses a push. The first reading is complete; at most two more look only at the open points and at what the fixes changed. What is left goes to the user in a menu: accept it, one more repair, or leave it. The reading is kept per branch until its points are settled: a plan, a message or a new session never starts it over (2.8.1). A new message never allows more checks (28 Dec 2026): only the choice of one more repair opens one. The reader reports facts (harm, reach, since when, the user's words) and `matters()` decides what holds the work; the rest is saved for later. A new point in a later reading counts only at a line the repair changed. Every plan has a "Done when" list, fixed before building, and the reader answers each line. What was read is remembered file by file, so an approval counts for a push only when everything the destination lacks was read; the rest is read first, without showing settled code again. `pair reread` asks for a new full reading.

Grill, research and ticket layout are guided by skills and recorded, not gated: code could only check that a file exists. After three exchanges on a plan the open points become requirements of the plan, and the code review holds the build to them; the user's own decisions win. For a spec they go to the user, who approves it anyway. Small fixes and reproduced bugs keep the light path: tests and one review, no spec.

## Sequence

1. Grill: the controller records typed messages and menu answers.
2. Grill ends: the partner drafts its approach from that record. The host drafts the spec before seeing it, then merges.
3. The partner checks the spec, the user reads one finished version and approves it. Its hash opens editing for all its tickets. Changing it closes editing until it is checked and approved again. Ordinary chat does not.
4. The change is reviewed when the turn ends, against the whole approved spec. Tickets are built test-first and committed freely in between.
5. The user gets the QA checklist.

## Rules

- One review owner per task. The skills' own reviewers step aside only when the controller confirms it is active for this task.
- States are told apart: automatic checks on, unavailable, switched off by the user. A fallback is never described as enforcement.
- Merges on GitHub itself are not covered: a site that deploys on merge needs a required check there. Not built.
- No Node or Git, or Codex hooks not trusted: the plugin works as it does today and says so. Setup reports what is on; the git hooks check a version marker as well.
- Login probes are cached and refreshed in the background.
- Skill text names actions ("ask with a menu", "start a fresh reviewer"), not one app's tools.

## Slices

1. Claude Code as host, any partner: the spec replaces pair's own plan (below).
2. The same with Codex as host.
3. One design choice shared with `visual-design`; roles in the preferences menu.
4. Real trials with Claude only, Codex only, both, and Windows.
5. Claude writes the code when Codex is the host.

## Slice 1: requirements

1. Answers given through AskUserQuestion, including free text, are recorded with their question for the session and repo, and reach the partner with the typed messages. Same scoping as messages: nothing from before the repo was touched, nothing while pair is off.
2. A spec under `docs/ultrapowers/specs/` written during the task becomes the active spec. The partner receives its text even when it is uncommitted; other documents stay out as now.
3. When the active spec is written, the partner checks it through the existing plan check, at most three exchanges.
4. Editing opens when the checked spec is approved by the user: a menu answer or a typed message to a question the controller can tie to this spec revision. A model cannot produce that approval. State how it is tied.
5. An approved spec opens editing with no second plan, stays open across its ticket commits and new user messages, and closes when the spec text changes or its work is approved.
6. Reviews receive the approved spec. An approval of code is tied to the spec revision: same code with a changed spec is reviewed again.
7. Without a spec, today's behaviour stays: small path, or the two-draft plan.
8. `spec`, `implement` and `review` skills: when the controller confirms it is active for the task, they skip their own model reviewers and do not ask for a second plan; otherwise they work exactly as today. The confirmation comes from the controller, not from the skill's judgement.
9. Event handling is written against a host-neutral shape, with fixture tests for Claude Code and Codex payloads, even though Codex as host ships in slice 2.
10. Tests in `tests/pair/` cover each point, use the fake model, and all existing tests still pass.

## Slice 1: built on 27 Dec 2026

A spec written with the Write tool is checked by the partner, at most three times, and approved by the user for that exact text: the menu choice "Approve <code>", a plain yes right after that question, or `pair accept`. It opens editing for all its tickets and replaces pair's own plan. A `[pair]` message tells the implement and review skills that pair reviews this build; without that message they work as before.

Left out on purpose, because none lets unreviewed code reach the remote: a new review when only the document of a finished spec changes, spec changes made in a sibling worktree, specs created by copying a file in the terminal, and the double review of small changes that have no spec.

## One permission: built on 27 Dec 2026

The user rejected an installation per repository. The plugin's own hooks now run the controller, without sudo. Consent is `~/.ultrapowers/pair/consent.json`: the answer, the folders it covers and what is left out. Only a typed `pair yes|no|never|allow` or the exact answer to the exact question writes it. It is read again before every model call. Pair starts in a repo at the first change, spec or push, never by opening it. The git hook runs a copy outside the plugin and holds a push only while a session with these hooks is active, so removing the plugin never blocks pushes. The sudo installation still works and takes precedence.

Next, as its own release: setup helps the user choose the folder Claude itself works in, with Claude Code's own settings, and new folders are added for now or for good. Temporary access to a folder never widens what may go to OpenAI.
