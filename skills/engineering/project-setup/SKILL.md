---
name: project-setup
description: "Use when setting up a new project, writing its CLAUDE.md, or when the user wants to change auto-commit, auto-push or similar preferences"
---

# Project Setup

## Overview

Generate a tailored CLAUDE.md for the current project with what the code does not show, or update workflow preferences when invoked in Preferences Mode.

## Process

1. **Scan the project** for what its files do not say by themselves.
2. **Ask only what you cannot find out,** in one menu of up to four questions: what the project is for, what must never happen in it, and any service or limit that the code does not show. Technical choices are yours.
3. **Write CLAUDE.md** in the project root. Every line is something Claude could not learn from the code:
   - what the project is for, in one line;
   - the exact test and deploy commands, when they are not obvious;
   - decisions and conventions nobody wrote down;
   - services or limits the code does not mention;
   - the user's hard rules, each with its reason.

   Leave out the stack, the folders, code examples and script lists: Claude reads those, and a copy goes out of date. Call the Skill tool with "writing-skills" for the wording.
4. **Show it to the user** and say in one line what each part is for.

What must never happen belongs in a deny rule, a hook or a CI check, with one sentence in CLAUDE.md. Offer to set that up.

## Preferences Mode

When invoked as "project-setup preferences", "change my workflow preferences", or `change prefs`:

1. Read current `.claude/ultrapowers-preferences.json` if it exists.
2. Show current values in the prompt itself:

   > "Current workflow prefs: auto-commit {on|off}, auto-push {on|off}, commit design docs {on|off}, suggest `ultrapowers-dev` {on|off}, suggest `ultrapowers-business` {on|off}. Reply `ok` to keep, or tell me what to change (e.g., `no auto-push`, `stop suggesting dev`)."

3. Understand what they ask, in any language, and change only that. The settings: `autoCommit`, `autoPush`, `commitDesignDocs`, and `suggestSiblingPacks.dev` and `.business` (true or false). "All off" and "all on" cover the first three. If the reply is unclear, ask once.

4. Write updated values to `.claude/ultrapowers-preferences.json`. Preserve keys the user didn't change.
5. Suggest adding to `.gitignore` if not already ignored.

## Flow setup (run once per repo)

Beyond CLAUDE.md, the build flow expects three things configured. Explore first, present what you found, confirm, then write. Lead each section with the recommended answer so the user can accept it in a word, and skip any section exploration already settled.

### A. Where tickets live

Default: **local files** under `.scratch/<feature>/issues/`. No CLI to install, no account to connect, nothing to get stuck in, and the tickets are identical either way — only the shape of the blocking edges changes.

Offer **GitHub Issues** only if a GitHub remote exists *and* the user asks for it. Record the choice in `docs/agents/issue-tracker.md`.

Add `.scratch/` to `.gitignore`.

### B. Domain docs

Default to **single-context**: one `CONTEXT.md` at the repo root plus `docs/adr/`. This fits almost every repo; write it without asking.

Offer **multi-context** (a root `CONTEXT-MAP.md` pointing at per-context `CONTEXT.md` files) only where exploration found monorepo signals: a `pnpm-workspace.yaml`, a `workspaces` field, or a populated `packages/*` each with its own `src/`.

Create neither file now. `domain-modeling` creates them lazily, when there is a first term or first decision to record.

### C. Workspace search (zvec-grep)

Optional, and it makes the agent faster and cheaper on this project. Never required, never re-prompted once declined.

1. **Detect.** Is `zg` on `PATH`? Does `.zvec-grep/` exist, and does `zg status` report the index ready?
2. **If present and indexed** — record it and move on. Nothing to do.
3. **If absent** — offer once, with the benefit in plain language and the prerequisite stated:

   > Optional: I can install a local search index for this project. It makes me noticeably faster and cheaper to run here, because I can find things without reading whole files. It needs Node 22 or newer and stays entirely on your machine. Want me to set it up? (`yes` / `no`)

   On `yes`:

   ```bash
   npm install -g @zvec/zvec-grep
   zg install --target claude --yes   # wires the MCP server and tool pre-approval
   zg index                           # builds the index for this repo
   ```

   Works on macOS, Linux and Windows. Tell the user to restart the session afterwards, since the MCP server is picked up at startup.

4. **Always add `.zvec-grep/` to `.gitignore`.** The index is machine-specific and must never be committed.
5. **Record the outcome** in `.claude/ultrapowers-preferences.json` under `workspaceSearch` (`"installed"`, `"declined"`, or `"unavailable"`) so the offer is made once, not every session.

Never index a repo without the user agreeing to it, and never rebuild or drop an existing index without being asked.

### Done

Tell the user what was configured and that they can edit `docs/agents/*.md` directly later. Re-running this skill is only needed to change where tickets live or start over.
