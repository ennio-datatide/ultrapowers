<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.png">
    <img src=".github/assets/logo.png" alt="Ultrapowers" width="140" />
  </picture>
</p>

<h1 align="center">Ultrapowers</h1>

<p align="center">
  <strong>Real engineering discipline for people who aren't engineers.</strong><br/>
  You describe an idea. Your agent asks the right questions, plans it, builds it, tests it and checks it with you.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/ennio-datatide/ultrapowers?color=6d28d9&style=flat-square"></a>
  <a href="https://github.com/ennio-datatide/ultrapowers/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/ennio-datatide/ultrapowers?color=6d28d9&style=flat-square"></a>
  <a href="https://github.com/ennio-datatide/ultrapowers/pulls"><img alt="PRs Welcome" src="https://img.shields.io/badge/PRs-welcome-6d28d9?style=flat-square"></a>
  <a href="https://docs.claude.com/en/docs/claude-code"><img alt="Claude Code" src="https://img.shields.io/badge/Claude%20Code-plugin-6d28d9?style=flat-square"></a>
</p>

<p align="center">
  <a href="https://datatide.io/ultrapowers"><strong>Documentation</strong></a> ·
  <a href="https://ultrapowers.dev"><strong>Course</strong></a> ·
  <a href="https://github.com/ennio-datatide/ultrapowers/issues"><strong>Issues</strong></a> ·
  <a href="RELEASE-NOTES.md"><strong>Release Notes</strong></a>
</p>

---

This is the free Ultrapowers plugin. The live program for business owners is at [ultrapowers.dev](https://ultrapowers.dev).

Ultrapowers is a plugin for Claude Code that runs a software project the way a careful team would, so you don't have to know how one works. It asks about everything you left open, looks up how the tools work today, writes a plan you approve, builds it in pieces you can try, and tests and reviews the result.

You decide what you want. The agent knows which step comes next, so there are no commands to learn.

## How It Works

| Phase | What happens |
|---|---|
| **1. Grill** | The agent asks you questions until nothing about the idea is left to guess. Each question comes with a recommended answer. It keeps a glossary of your words and a log of your decisions, so the next session starts from there. Then it researches how the tools involved work today. |
| **2. Spec** | It writes up what you agreed: the problem, the solution, who does what with it, and the pieces it will be built in. You approve this once, before anything is built. |
| **3. Tickets** | It splits the work into small pieces. Each one does something you can see. |
| **4. Implement** | It builds the pieces in order, writing the test first, and gives each one a fresh start so it doesn't lose track. |
| **5. Review** | It checks the finished work twice: against the project's standards and against what you asked for. Then you get a checklist in plain language to try it yourself. |

Small features can skip Tickets. A bug skips the whole flow and goes to a skill that finds the cause before changing anything.

### Example

> "Build me a real-time notification system."

The agent asks what a notification means here, who sees it, what happens when somebody is offline, and what counts as read. It checks current practice and writes a spec for you to approve. It builds the pieces and hands you a checklist: *open two browser windows, send a message in one, and it should show up in the other within a second.*

## Installation

In Claude Code:

```bash
/plugin marketplace add ennio-datatide/ultrapowers
/plugin install ultrapowers@ultrapowers
```

This also installs [Impeccable](https://github.com/pbakaus/impeccable), which does the design work. You need `jq` (`brew install jq` on macOS, `apt install jq` on Debian and Ubuntu).

New to Claude Code? Once the plugin is installed, ask your agent to set up Claude Code. It walks you through the basic tools, safe storage for your keys, and sensible defaults, on macOS or Windows.

To check that it works, start a new session and say *"help me plan a new feature"*. The agent should start asking you questions.

### Other Harnesses

Ultrapowers is made for Claude Code. Elsewhere you get the skills, and some of what runs by itself is missing.

| Harness | Install guide |
|---|---|
| OpenCode | [.opencode/INSTALL.md](.opencode/INSTALL.md) |
| Codex | [.codex/INSTALL.md](.codex/INSTALL.md) |
| Cursor | Plugin manifest in [.cursor-plugin](.cursor-plugin/plugin.json) |
| Gemini CLI | Extension manifest in [gemini-extension.json](gemini-extension.json) |

## Before Anything Goes Out

What other people will get is shown to you first, and the agent asks: a change to a live site, an email or a post, a payment, money for ads. Say "stop asking me before publishing" to let site changes go out by themselves, for one project or for all. Messages and money are always asked about.

A script of your own that sends something, or a click on a web page, can't be recognised for certain. The agent is told to ask there too, but nothing enforces it. The [release notes](RELEASE-NOTES.md) list what it covers.

The agent commits as it works and publishes once, when the whole request is finished. Say "change prefs" to turn either off for a project.

## With Codex as Well

This is an early version, for macOS. If you also have a ChatGPT plan and Codex is signed in, Claude asks once whether Codex may check its work, and in which folder. From then on Codex checks the plan of a bigger job, and reads the finished work before it goes online. Claude repairs what matters and Codex looks at the repairs once. If something is still open, you decide in a menu.

Nothing outside that folder is sent to OpenAI. `pair never <folder>` leaves a project out, and `pair no` stops it. What is sent, and what it can't catch, is in the [release notes](RELEASE-NOTES.md).

## What's Inside

### The Flow

- **grill**: asks until the idea is clear, and builds the project's vocabulary along the way
- **spec**: writes up the problem, the solution and the decisions
- **tickets**: splits the work into pieces you can see working
- **implement**: builds them test-first, with a review after each one
- **review**: checks standards and spec separately, and writes your checklist

### Engineering

- **grilling**: the way of asking, in rounds, with a recommended answer for every question
- **domain-modeling**: keeps your glossary and the log of decisions
- **deep-research**: finds out how things are done today, before the spec
- **codebase-design**: a lot of behaviour behind a small interface
- **visual-design**: gives you three design directions to choose from before a page is built
- **design-review**: checks a finished page and reports what it found
- **test-driven-development**: one failing test, then the code that makes it pass
- **systematic-debugging**: reproduces the bug before explaining it
- **resolving-merge-conflicts**: resolves each conflict by what both sides meant
- **prototype**: throwaway code that answers one design question
- **wizard**: a guided script for steps only a person can do, such as keys, dashboards and DNS
- **vet-before-install**: reads a plugin, package or installer before it goes on your computer, and gives a verdict
- **workspace-search**: finds things without reading whole files, with optional local search through [zvec-grep](https://github.com/zvec-ai/zvec-grep)
- **improve-codebase-architecture**: a survey of what is worth tidying up
- **project-setup**: sets up tickets, project documents and preferences

### Everyday Help

- **wait-what**: explains the last answer again in plain English. You call this one yourself
- **handoff**: a summary so another session or person can continue
- **headless-agents**: spots chores that could run by themselves, and sets them up on your computer or a server with your own Claude plan
- **claude-code-setup**: sets up Claude Code on macOS or Windows
- **student-view**, **full-view**: switch the screen between a calm view and the detailed one

### Behind the Scenes

- **using-ultrapowers**: the map of the phases
- **no-permission-asks**, **autonomous-decision**: why the agent decides technical things itself
- **consulting-the-advisor**: a stronger model gives advice to sessions on a faster one
- **writing-skills**: how to write documents that agents use

`skills/misc/` holds **using-git-worktrees**, **writing-claude-code-hooks**, **skills-audit** and **skills-creation**. They aren't loaded by default. Ask for one by name to use it.

## Companion Plugins

- **[ultrapowers-dev](https://github.com/ennio-datatide/ultrapowers-dev)**: programming languages, frameworks, architecture and AI agents
- **[ultrapowers-business](https://github.com/ennio-datatide/ultrapowers-business)**: marketing, sales, finance and compliance

```bash
/plugin install ultrapowers-dev@ultrapowers
/plugin install ultrapowers-business@ultrapowers
```

When they are installed, the agent uses their skills in its plans by itself.

## Updating

```bash
/plugin update ultrapowers
```

## Learn to Work This Way

[Ultrapowers, the live program](https://ultrapowers.dev), is for people who run a small business or work for themselves. In five weeks online you teach AI how you do things, so it can do the jobs you repeat. You don't need to know how to code.

If you'd rather have someone build it for you, [DataTide](https://datatide.io) does that.

## Contributing

1. Fork the repository and create a branch
2. Follow the `writing-skills` skill for a new skill or a change to one
3. Open a pull request

## Credits and License

Ultrapowers is made by [Ennio Maldonado](https://www.enniomaldonado.com) at [DataTide](https://datatide.io), under the [MIT License](LICENSE). Some skills began with ideas and text from [Matt Pocock's skills](https://github.com/mattpocock/skills) and Jesse Vincent's [Superpowers](https://github.com/obra/superpowers). Third-party notices are in [LICENSE](LICENSE) and [NOTICE](NOTICE).
