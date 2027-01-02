# Ultrapowers Release Notes

> **Note on versioning:** Ultrapowers started at 1.0.0 on 2026-03-18 with its own release line. Earlier numbers (5.x) that appeared in plugin metadata were inherited from the upstream base and are no longer used. Upstream history remains credited at the end of the README; this changelog covers Ultrapowers' own releases only.

## v2.9.7 (2027-01-02)

- **Pair no longer stops a command with "git diff-tree failed".** It happened when git had cleared away part of what Pair remembered about your project. Now Pair notices, works out again what is new, and goes on.
- **Fits version 2.0.0 of the development skills.** That pack went from 55 skills to 13, and plans no longer suggest the ones that are gone.
- For people who work on this plugin: the tests delete the temporary folders they create.

## v2.9.6 (2027-01-02)

- **Small, clear changes are just done.** Only something new, or a change big enough to agree on first, starts the interview. Two rules said the opposite of each other.
- **Claude can read and commit your settings files again.** The check that protects linter and compiler settings also stopped harmless commands, such as reading `tsconfig.json`. Now it stops only shell commands that change those files.
- **Gemini and OpenCode load the introduction again.** Both looked for it in a folder that had moved.
- **A new project's CLAUDE.md is short.** It holds what the code does not show, and leaves out lists of folders, tools and scripts.
- **First-time setup no longer contradicts itself.** The personal instructions it writes do not turn off the menus any more, and both places now say the same about a key pasted into the chat.
- **Preferences are asked for one by one.** A file that held only some of them could turn on automatic pushing without asking you.
- **Shorter instructions.** The `autonomous-decision` skill is gone; its rule is in the text every session starts with. Several other skills lost repeated or outdated parts.

## v2.9.5 (2026-12-29)

- **Codex's checks no longer hold up the chat.** They take one to five minutes, and until now the chat stood still for that time. Now they run in the background.
  - The end of a turn takes about half a second. When the check finds something, Claude is woken and goes on by itself. When all is well, you see it with your next message.
  - A push that still needs its check is refused at once. Claude hears when the check is done and pushes again. Nothing goes out unread, as before.
  - Claude starts building while Codex reads the plan. Points come in as soon as they are there.
- The check of a spec, and the one before a site is put online or a pull request is merged, still wait for their result. So do runs without a chat, such as scheduled ones, because nobody could be woken there.
- **The old installation with `sudo` is gone.** Pair comes with the plugin and is set up once with a yes; there is no second way to install it any more.

## v2.9.4 (2026-12-28)

- **What Pair says goes to the chat that started it.** With several chats open, the findings about one chat's work could land in another one that had only looked at the project. That other chat also used up the checks, and its answer in the menu counted.
  - Findings, the question what to do with them, notes and the reminder of approved work now appear only in the chat they belong to. Only that chat's menu answer counts. What you type yourself, such as "pair accept", works in any chat.
  - A chat that worked next to it is told once, in one line, that its change is read when it goes out.
  - When another chat publishes the work, the open points move to that chat, so a closed chat never blocks a push. This also holds between two copies of one project.
  - A chat that only looks around no longer makes Pair take another chat's unfinished work for your own edits.
- **Two chats at the same moment no longer overwrite each other's notes in Pair.** An answer or a check that comes too late, after another chat took over, does not count.
- **Quicker hooks.** Pair starts git about half as often: 36 times instead of 70 at the end of a turn with a check, and not at all for a message in a chat without work.
- For people who work on this plugin: `node tests/pair/run.mjs` runs the tests on several cores.
- **Smaller fixes.** An answer about one project counts next to a reminder about another. In a package.json, `preview` asks for no plan and `dev:deploy` does.
- Chats that are already open keep the old behaviour until you open them again.

## v2.9.3 (2026-12-28)

- **No more waiting a minute after each message.** When a check by Codex was stopped halfway, it left a lock behind in that project. From then on, every message in a chat that had been there waited 60 seconds. There is no such lock any more, and one that an older version left does nothing.
  - A message in a chat that worked in ten projects now takes about half a second in this plugin.
- **Four gaps of 2.9.2 closed.**
  - A chat that only answers a question no longer has the unfinished work of another chat read.
  - What you edit yourself stays yours, also when Claude's answer ends with a question.
  - Changing how an app starts, or where a package is published, asks for a plan. Packages and the test command do not.
  - You are told that a big change had no plan, also after you accepted open points.
- **With only Claude there is still no second reading.** That is the next release.

## v2.9.2 (2026-12-28)

- **Working with Codex is lighter.** Claude starts at once, also on big jobs. Nothing is locked and no command is changed on its way.
  - **One plan, one check.** When a job gets big, or touches something sensitive such as sign-in, payments or a database, Claude writes a one-page plan with a "Done when" list. Saving it starts one check by Codex. Its points join the plan.
  - **One reading, one look at the repairs.** Codex reads bigger work when it is finished, and everything before it goes online. If a serious point is still open after the repairs, you decide in a menu, as before.
  - **Small changes just go on** and are read when they go out.
  - **Only the chat that did the work has it read.** A chat that only looked at a project no longer starts a reading there or uses one up. Two chats that publish at the same moment each get their own answer.
  - **What you edit yourself stays yours,** also when you then only ask Claude a question.
  - **A command that Claude leaves running cannot publish or send.** That happens in the foreground, where you are asked.
- **One approval for a big job.** The spec lists the pieces it will be built in, and you approve both at once.
- **Less talk at the start.** Each session began with about 1,100 words of instructions. Now it is under 300, without the rule to open a skill at the slightest chance that it fits.
- **Three hooks are gone:** the one that guessed a skill for each message, the one that stopped Claude because of certain phrases, and the one that suggested typing `/compact`. Claude Code compacts by itself.
- **The status line stays green** until Claude Code should have compacted and did not. This is for new setups; run the setup again to get it on a computer that has the old one.
- **When Codex is away,** a plan goes on without its check, and the closing message says so. Finished work still waits for it before it goes online. The next release lets a second Claude read it instead.
- **With only Claude there is no second reading yet.** You are still asked before anything reaches people. The next release adds a fresh Claude that reads the finished work.

## v2.9.1 (2026-12-28)

- **The setup asks nobody to type a command.** When a key has to be stored, or your Mac password is needed to install something, Claude opens a small window and you type it there. It never reaches the chat. Claude also starts the GitHub login itself; you approve it in the browser. A setup from before is offered the new version, and the old helpers are replaced first.
  - On Windows this uses the same idea with `cc-secrets.ps1 open`. The script was tested with PowerShell on a Mac, not yet on a real Windows computer.
- **Gaps of 2.9.0 closed.**
  - One yes is one send, also when several calls arrive at the very same moment. On a Mac two of them could use the same yes.
  - An attachment with a very long path that changes after your yes is asked about again.
  - Your answers about publishing cannot be changed from a folder above them, through a link, or by a program that writes its result there.
  - Without Node, any live command of Stripe makes the app ask.
  - A command started through the key store on Windows is asked about like any other, and a deployment with another set of keys counts as another place.
  - "Site changes" for one project also counts when a push has to be tried again.
  - Asking for help (`git push -h`) is no longer taken for publishing.
  - Claude keeps the log of a running preview outside the project, so that it does not end your yes to a deployment.

## v2.9.0 (2026-12-28)

- **You see it before other people do.** Before something reaches people outside or moves money, Claude shows you the finished thing and asks once, in a menu. For everybody, with or without Codex. It covers a change to a live site (by `git push`, by merging a pull request, or straight to a host such as Vercel, Netlify or Cloudflare), emails and posts, charges and refunds, and money for ads.
  - **A yes covers exactly what you saw, once.** Another text, another list of people, another version or another place is asked about again. The version you said yes to is the one that goes out.
  - **Nothing else is held.** Work branches, previews, drafts and looking things up need no question.
  - **With Codex, the question comes after its check,** so you are only asked about work that passed. A direct deployment and a pull request are now read first too, as a push already was.
- **You answer once how to publish.** "When work has passed its checks and customers will not notice it, may Claude publish it by itself?" You see this the first time Claude publishes, if an earlier setup made the app ask before every push. After either answer the plugin asks instead of the app, so you never get two questions about the same thing. The app's own rule is taken out of your settings, and a copy of the old settings is kept beside them.
- **Fewer questions, if you want.** Say "stop asking me before publishing" and choose site changes, for one project or for all. Places you already said yes to then get their updates without a question. Messages to people, payments, refunds, money for ads and the first time in a new place are always asked. Say "ask me again" to go back.
- **From request to published, without a terminal.** Claude publishes once, when the whole request is built and checked, then looks at the live result and gives you the link.
- **What it cannot recognise:** a script of your own that sends something, a click in a web page, a tool with an unusual name, a draft you change yourself in another window, and a work branch that you later turn into the live one at your host. Claude is told to ask you there, but nothing enforces it. The questions are in English for now. Automations that run without you keep working as you set them up.
- **If you installed pair with an administrator password,** remove that installation: it keeps its own older rules, and the check of direct deployments does not reach projects that only it knows.
- **Claude knows where the parts of a page come from.** It uses what the browser already has, then Base UI for the hard ones (menus, tooltips, lists with search) in React projects, always with your design on top. It no longer brings in libraries with their own look unless you ask.
- **Smaller repairs.** A chat opened before pair was set up now says in plain words that its work was not checked. A refused push no longer promises a check when none is left. Your own push hook runs after the check, so it no longer uploads something that is then refused. Two leftovers of 2.8.4 about Homebrew's folder are gone.

## v2.8.4 (2026-12-28)

- **Codex sees what you asked for again.** Your messages stay out of a review when Claude opens a project outside the folder you allowed. Homebrew keeps its own folder as a git project, so on a Mac with Homebrew almost any command hid the whole chat. Using its programs no longer counts. Everything else that hid your messages before still does.
  - **You are told once when a chat is hidden,** and which folder caused it when that is known. A new chat that stays in your folder shows your messages again.
  - **A hidden chat no longer gets objections about what you asked for.** Codex then judges the plan and the code, and knows that it cannot see your answers.

## v2.8.3 (2026-12-28)

- **Only the project you work in is reviewed.** When Claude looked at another project, for example at its last commit, pair reviewed the unfinished work there too and asked for repairs nobody wanted. At the end of a turn it now reviews the project the chat is open in and those Claude worked in. Nothing changes for a push: it is always checked.

## v2.8.2 (2026-12-28)

- **Commands about two projects work again.** Before a plan, pair keeps terminal commands from changing project files. When a command named two projects it checks, that protection failed to start: even reading files gave "sandbox_apply: Operation not permitted", and Claude started a plan nobody needed. Both projects are now protected together, also when one is inside the other. A program that cannot start its own sandbox no longer starts a plan either.

## v2.8.1 (2026-12-28)

- **Pair knows when a change is good enough.** Before, any new point could hold the work, so a check could go on for days. Now the reader reports facts and the code of the plugin decides.
  - **What holds a change:** lost data, an exposed secret, wrong payments, or something sent or published unasked, when a real person could get there; and, in normal use, something people do every day that stopped working or something you asked for that does not work. The rest goes to a list for later in `~/.ultrapowers/pair/later`, and you see it once.
  - **Every plan says when it is done,** in 1 to 10 lines you can check yourself. At the end you see how many work, and what nobody could check. With a spec, its user stories are that list, and a spec without them is sent back.
  - **Three readings at most:** one of everything, then two of the repairs. A new point in a later reading counts only when the repair caused it. Before the last one, Claude takes out the piece that causes the trouble.
  - **Then one question for you,** in a menu: accept it, with the danger named in the option, try one more repair, or leave it for now. Your other messages never start another round for that work, and neither does a second working folder of the same project (a git worktree). A separate clone counts on its own. Once the code has no open points, what is changed after that is new work with its own readings.
- **Pair reads a change in full once.** In 2.8.0 a version Codex had already read and approved could still not be pushed: a plan for the fixes, a new message after the last check, or an approval given at the end of a turn could each lead to a new full reading. Now the reading is kept until its points are settled, across plans, messages and sessions. After it, Codex checks what changed since, the points still open, and anything new you asked for.
  - **Approved means it can go out,** also when the approval came at the end of a turn, as long as everything that is not published yet was read. When only part of it was, pair says so, and reads the rest before the push.
  - **Approved and published are told apart.** If Claude Code refuses the push itself, Claude asks you in the chat and tries once more after your yes. You are not sent to a terminal.
  - **Big changes get the time they need.** The check no longer stops after four and a half minutes. If it still runs out of time, the same reading goes on at the next try.
  - **What counts is the place you publish to.** A file is read as it changes there, and the tests run when that place gets something new, also when another branch has it already. Work approved in separate versions gets one short check that it fits together before it goes out in a new combination.
  - **Nothing goes out unasked.** After an approval Claude publishes only what you asked to publish, and a change too big for one check goes out in smaller parts only after your yes.
  - **You can also type `pair reread`** for a new full reading of everything not published yet, for example before a large release. Because later checks look only at what changed, something the first reading missed can go out without it.
- **One version number.** The plugin files for Codex, Cursor and Gemini and `package.json` still said 2.1.1.

## v2.8.0 (2026-12-27)

- **Pair (early version, optional): Claude writes the code and Codex checks it.** For people with both a Claude and a ChatGPT plan, on macOS, with Claude Code as the app in use, and Node, Git and the Codex CLI installed. Codex checks the spec before you approve it and reviews the finished build against it. When Claude tries to push code nobody reviewed, the push stops, the review starts, and Claude pushes again once it is approved. Local commits and your own pushes are free. Without a spec, larger or riskier changes start from a plan both models worked on. After one full review and two checks of the fixes, what is left goes to you.
  - **You are asked once.** The first time Claude edits code in a git project and Codex is signed in, Claude asks whether Codex may check its work, and for which folder: all the projects next to this one, or only this one. The answer is kept for this computer. Until you say yes, nothing is sent and nothing is held; the checks start with the next change after it. You can also type `pair yes <folder>`.
  - **Nothing outside that folder is sent.** To leave out a project inside it, such as a client's, type `pair never <folder>`: other clones of it are left out too. A session in which Claude opens it, or a project outside the allowed folder, keeps all its messages out of reviews. `pair allow <folder>` undoes that. `pair no` stops everything.
  - **What leaves the computer:** Codex can read the code of the project being worked on, the spec or plan, your recent messages and menu answers in that session (up to 40, which can include earlier tasks), and screenshots in the older per-project installation if you set them up. They go to OpenAI through your own Codex login and use that plan's limits. Files with secret-looking names (such as `.env` or `.pem`) are held back, also under a new name if the content is the same, and a push that would publish one waits for you. A secret written inside an ordinary file, a message or a screenshot is not detected.
  - **What it adds to a project:** a pre-push hook in its `.git` folder, which keeps running a hook you already had. Projects with their own hooks folder (husky) are left alone, and there Claude has to run a plain `git push` as a command of its own, which is checked first. A push is held only while Claude runs it with this plugin active, so removing the plugin never blocks your pushes.
  - **Tests:** pair does not run a project's tests until Claude has run the whole suite there with your permission. After that they must pass on exactly the version that goes out.
  - **You type:** `pair status`, `pair off` (this project, for 12 hours; with the project's name when the session works in several), `pair on`, `pair accept` (with the branch name when several are waiting), `pair pick 1`, 2 or 3.
  - **Its limits:** it catches forgotten and skipped reviews. It is not tamper-proof, because it runs with the same rights as Claude. If Codex is not available, pair says so and does not replace it with another model.
  - **Not covered yet:** Codex as the app in use, one subscription only, Windows and Linux, and merges made on GitHub itself. There the plugin works as before.
- **`spec`, `implement` and `review` work with pair.** When a `[pair]` message confirms that pair is checking this build, `implement` and `review` skip their own model reviewers so nothing is reviewed twice. `spec` still writes the document and asks for your approval. Without that message all three work as before.

## v2.7.0 (2026-11-07)

- **Vet before install.** New skill `vet-before-install`. Before Claude installs or adds a plugin, marketplace, skill, MCP server, hook, package, `curl | sh` installer, repo to run, binary or model, it reads it without running it: what the install brings, who publishes it, red flags in the code, what it can touch and where data goes, known vulnerabilities. Then it gives a verdict (install, install with mitigations, don't) and the safe commands: pinned versions, narrow permissions, services on localhost, how to uninstall. After an install the user ran themselves, it checks what actually landed. `attacks.md` holds the attack modes it checks for, with real incidents (slopsquatting, compromised maintainers and the Shai-Hulud worm, xz-utils, tj-actions, malicious MCP servers, tool poisoning, malicious skills and hidden Unicode, Claude Code project-file CVEs, pickle models, quarantine removal) and read-only sweeps.

## v2.6.0 (2026-11-06)

- **Chores that run on their own.** New skill `headless-agents`. When the user asks to automate something, or describes a chore with a rhythm or a cause ("every Monday", "each time I...", "I always forget to..."), Claude suggests it in one line after the task at hand, as a result with its moment, and proposes the trigger (time, start or wake, a folder, a new item online, a condition, a webhook, the calendar, another agent, by hand). It says whether it should run on this computer or on a VPS, installs Nightshift there (headless Claude Code agents on the user's Pro or Max login), and hands the agent itself to Nightshift's own skill, `nightshift-agents`, which it installs too.

## v2.5.1 (2026-10-28)

- **No "Done" on a plain question.** The Plain output style opened every answer with ✅ and a word for "done", even when the user had only asked something and nothing was done. A question now gets a direct answer; the ✅ opener is kept for finished work.

## v2.5.0 (2026-10-28)

- **An older setup gets brought up to date.** `claude-code-setup` records its version (`assets/setup-version`, now 2) in `~/.claude/ultrapowers-user-profile.json` when it finishes. On a computer set up with it, the session-start hook compares that with the plugin's own and, when it is older, has Claude say what the newer setup adds and offer to run it again (it keeps everything). Computers never set up with it are left alone.
- **The update notice works in one step.** It used to suggest `/plugin update ultrapowers`, which does nothing until the marketplace listing is refreshed. Claude now offers to update and, when the user agrees, runs `claude plugin marketplace update ultrapowers` and `claude plugin update ultrapowers@ultrapowers`, then asks for `/reload-plugins`.

## v2.4.1 (2026-10-28)

- **Ultrapowers updates itself.** `claude-code-setup` registers the ultrapowers marketplace with `autoUpdate: true`, so Claude Code refreshes it and updates its plugins in the background after startup (third-party marketplaces are off by default). To update by hand in one step, ask Claude: it runs `claude plugin marketplace update ultrapowers` and `claude plugin update ultrapowers@ultrapowers`.

## v2.4.0 (2026-10-28)

- **Grill asks with a menu instead of a wall of text.** Each round goes through Claude Code's question menu (up to 4 questions, 2 to 4 options each): the recommendation first, Enter to accept it, "Other" to type your own answer, one line before saying where you are and a two-line recap after. The calibration, the workflow preferences, the spec and tickets approvals and the design direction (with a sketch per option) use the same menu. The numbered text format stays as the fallback where the menu does not exist (sub-agents, `-p` runs, other harnesses). Tested in a live session: the menu shows one tab per question, the recommendation first and "Type something".
- **A quieter screen for people who are not technical.** `claude-code-setup` asks once whether the person is technical and saves it where grill reads it. Not technical: Claude Code starts in focus view (the message, one line for the work, the answer) with the new **Plain** output style (`ultrapowers:Plain`): every answer starts with ✅ what is done and 👉 what they have to do, no running commentary, decisions as a menu. Technical: the normal view and style. Both get a few tips about getting around the screen, written in their own language, next to Claude Code's tips. `scripts/apply-display.mjs` applies it, never overwriting a value the person chose.
- **`/student-view` and `/full-view`** switch this computer between the two, so a teacher sharing their screen sees what students see.
- **No command to change folder.** The personal instructions and the hand-over say to open `claude` and say which project to work in, instead of starting Claude Code inside the folder.

## v2.3.0 (2026-10-28)

- **The pulse mod, installed by `claude-code-setup`, so a student's screen looks like the class:** one row under the prompt with what needs attention, the tool running now and its timer, agents, the turn, the 5h and 7d limits against their pace, and the cost. It uses only Claude Code's own APIs (rendering, clock, session), so it behaves the same on macOS and Windows. It lives in `mods/pulse`, is listed as `pulse@ultrapowers`, needs Claude Code 2.1.290 or later, and `check-env.sh` reports it as `plugin-pulse`. The alerts mod is not shipped: its sounds and notifications depend on the operating system and were only tested on macOS.

## v2.2.2 (2026-10-26)

- **Synced with Matt Pocock's skills** (audited through `5beb35b`; details in `docs/ultrapowers/upstream-sync-log.md`):
  - `test-driven-development` takes seams from the spec, decides missing ones through `autonomous-decision`, and notes in one line what each seam catches and misses.
  - `systematic-debugging` diffs against an untouched copy when a failing test had to be forced red.
  - `grilling` words each question so a plain `ok` accepts the recommendation.
  - `handoff` writes to `$TMPDIR` (falling back to `/tmp`, or `%TEMP%` on Windows) and reports the path.
  - `implement` and `review` dispatch their sub-agents in the foreground and wait for every report.
  - `wizard/template.sh` is upstream's current version.
- **`visual-design` ignores Impeccable's own update notices**, since its version comes pinned with ultrapowers. Tested in a fresh session: the grill shapes the page with Impeccable, then shows three directions plus the conventional one and stops at the checkpoint without building.

## v2.2.1 (2026-10-25)

- **Impeccable is declared as a dependency in the marketplace entry only, not in `plugin.json`.** A dependency in `plugin.json` that is missing stops ultrapowers from loading, and `claude plugin update` from 2.1.1 does not install a newly added one. A fresh install still brings Impeccable; an update that lacks it keeps working, and `visual-design` and `claude-code-setup` install it the first time it is needed.

## v2.2.0 (2026-10-25)

### Design is Impeccable, installed with ultrapowers

- **One plugin to install.** Impeccable is listed in the ultrapowers marketplace (fetched from its own repository, pinned to commit `3671d50`, version 4.7.1) and declared as a dependency, so installing or updating ultrapowers installs it too.
- **The user chooses the design direction.** `visual-design` hands each design task to Impeccable and makes the choice of direction a sanctioned checkpoint: three options, the user picks, nothing is built before. `autonomous-decision` and `no-permission-asks` say so.
- **One set of design files.** The root `PRODUCT.md` and `DESIGN.md` that Impeccable keeps; `docs/ultrapowers/design/` is merged into them and retired.
- **`design-review` runs Impeccable's audit, critique, clarify, harden and polish**, still reported rather than silently fixed.
- **Removed:** the condensed copies of Impeccable's material (`MOVES.md`, `AUDIT.md`, `HARDEN.md`).
- **claude-code-setup** no longer installs Impeccable from its own marketplace. It checks the copy that comes with ultrapowers and turns off an older second copy (`impeccable@impeccable`) so skills do not load twice.

## v2.1.1 (2026-10-17)

### claude-code-setup

- **Project tokens live in the project's `.env`, loaded, never opened.** The personal instructions now tell Claude to load `.env` into the command that needs it (`set -a; source .env; set +a`) without showing the values, and to save a token pasted in the chat into `.env` instead of refusing it. The secrets tool with an approval prompt stays for the most sensitive keys. The block on reading `.env` files is unchanged.
- **Plainer words.** Claude prefers the everyday word and explains each technical term the first time it comes up.

## v2.1.0 (2026-10-16)

### Recommended Claude Code setup

- **New `claude-code-setup` skill** (`skills/productivity/`). Takes a new macOS or Windows computer from "Claude Code is installed" to "ready to build": basic tools, safe storage for secrets with an approval prompt on every use, safety defaults merged into `~/.claude/settings.json`, personal instructions in `~/.claude/CLAUDE.md`, and the projects folder. Safe to re-run.
- **Installs the rest of the recommended plugins.** `ultrapowers-dev`, `ultrapowers-business` and the [Impeccable](https://github.com/pbakaus/impeccable) design plugin, each skipped when already present. ultrapowers itself is never reinstalled from inside its own skill.
- **The recommended configuration, merged without overriding anything already chosen.** Claude Code starts in auto mode with the block and ask rules for secrets, `.env` files, credentials, force pushes and deletes kept in place; fullscreen display, prose wrapped at 100 columns, dynamic workflows and phone notifications on.
- **A cross-platform status line** (`statusline.mjs`, Node only): session, folder, git branch with staged, changed and conflicted counts, model, and a context bar that turns amber at 70% and red at 85%.
- **The "ultrapowers" theme**, shipped by the plugin in `themes/`, keeps the user's messages, the dimmed working steps and Claude's answers clearly apart. The setup selects it (`custom:ultrapowers:ultrapowers`) only when no theme is set.
- **No-prompts mode stays a deliberate choice.** The personal instructions explain that Claude Code cannot switch itself into it: the user restarts with `claude --dangerously-skip-permissions`, only inside a project folder with git, never the home folder, and the block rules still protect secrets and force pushes.
- **GitHub login can wait.** The git identity is always set; `gh auth login` is optional and does not block the setup.

---

## v1.2.0 (2026-04-24)

### Workflow defaults & sibling-pack integration

- **Persistent workflow preferences per repo.** `.claude/ultrapowers-preferences.json` stores `autoCommit`, `autoPush`, `commitDesignDocs`, and sibling-pack suggestion flags. Brainstorming asks once — one confirm-or-tweak prompt — then every downstream skill (writing-plans, subagent-driven-development, executing-plans, finishing-a-development-branch) respects the setting. New defaults: auto-commit on, auto-push on, design docs local.
- **Transparent sibling-pack awareness.** When `ultrapowers-dev` or `ultrapowers-business` are installed, the workflow silently references their skills in specs, audits, and plan annotations. Missing pack triggers one blocking "install / skip / stop suggesting" prompt rather than passive mention.
- **Architecture profile matching.** Two seed profiles (`marketing-content-site` with Astro/Tailwind/Netlify, `saas-product-app` with Next.js/Clerk/Stripe/Supabase/Vercel) seed one of the 2–3 approaches proposed during brainstorming's step 5. Stacks store tool identity only — deep-research resolves the current latest version at each run, so the library never goes stale.
- **Tone calibration.** First brainstorming question reads the user's comfort with technical terms (dev/PM vs creator/founder). Stored in user-level `~/.claude/ultrapowers-user-profile.json`. Every downstream prompt adapts tone; recommended tech stays best-in-class regardless.
- **Auto-pick execution approach.** Subagent-driven development is selected automatically after a plan is written — the workflow only asks when it would not pick it. `finishing-a-development-branch` auto-picks push + PR when `autoPush` is on; destructive discard always requires typed confirmation.
- **Intentional recommendations during brainstorming.** Default is neutral presentation of approaches, but recommending is valid when there's strong signal (especially for non-technical users facing decision paralysis). One line of rationale grounded in the user's stated context.
- **Visual companion removed.** Browser-based companion scripts, helper UI, and the skill section were deleted — the feature did not work well enough to justify the complexity.

### Upstream sync

- **Documented sync process.** New `docs/ultrapowers/upstream-sync-log.md` captures the `obra/superpowers` audit workflow: `git log <last-audited>..upstream/main`, classify each commit (incorporated / skipped with rationale / noted for future), cherry-pick the keepers, then `git merge -s ours upstream/main` to reset the "N commits behind" counter while preserving an auditable record.
- **Sync through upstream `6efe32c`.** 53 upstream commits reviewed; nothing incorporated this round (all "take" candidates already present via earlier cherry-picks; others inapplicable to the fork's feature set).

### Branding

- Logo, social preview image, and status badges added to the README; assets under `.github/assets/`.

---

## v1.1.0 (2026-03-23)

### Hooks ecosystem

- **Hook profile gating** — three profiles (`minimal`, `standard`, `strict`) control which hooks activate. Configured per-repo.
- **config-protection hook** — blocks edits to linter/formatter config files unless explicitly whitelisted.
- **auto-format hook** — formats files automatically after Edit/Write tool use.
- **compaction-suggestion hook** — detects natural boundaries and suggests `/compact` when the context window is approaching pressure.
- **Hook registration** — `hooks.json` now registers `PreToolUse`, `PostToolUse`, and `TaskCompleted` events.

### project-setup skill

- Interactive CLAUDE.md generator that walks users through project conventions, team workflow, and stack choices, producing a tailored CLAUDE.md for the repo.

### Workflow preferences (initial)

- Persistent preferences per repo (foundation for the 1.2.0 defaults/UX refinement).
- Downstream skills read the preferences file and respect `autoCommit` / `autoPush` / `commitDesignDocs`.

### Platform expansion

- **Copilot CLI** — tool mapping, install docs, and platform detection for session-start context injection.
- **OpenCode** — inject bootstrap as user message (not system), align skills path across bootstrap/runtime/tests.
- **Codex** — named agent dispatch documentation in `references/codex-tools.md`.

### Fixes

- `writing-skills` frontmatter docs corrected: frontmatter is `name` and `description`, not "only two fields" ambiguity.
- `package.json` version pinned to `0.1.0` independently of the plugin version in `plugin.json`.

---

## v1.0.0 (2026-03-18) — Fork launch

Ultrapowers launches with a research-first workflow.

### Research-driven pipeline

Three new skills that run automatically after brainstorming produces an approved spec:

- **deep-research** — researches the current state of the art for every technology and pattern in the spec before implementation planning begins. Uses documentation (context7), web search, and web fetch. Cross-references multiple sources. Runs 100% of the time (cannot be skipped).
- **skills-audit** — classifies every required competency as **Covered / Stale / Missing / External**. Two-part audit: foundational development skills (language best practices, testing, design patterns, architecture, etc.) and domain competencies from the research brief.
- **skills-creation** — creates new or updates existing skills to fill gaps. Knowledge compounds across sessions; each project makes the agent smarter at the next one.

### Foundational development skills checklist

- Language-agnostic **category** skills (one per concern: testing/TDD, error-handling, design-patterns, architecture, database, caching, API design, observability, resilience, auth, background jobs, RAG/AI, CI/CD, type safety).
- Language-specific **best-practices** skills (one per language: `<language>-best-practices`).
- Guidance for when each category applies based on spec characteristics.

### Companion plugins

- **ultrapowers-dev** — development skills (language best practices, framework patterns, agentic patterns, architecture fundamentals).
- **ultrapowers-business** — business skills (marketing, SEO, copywriting, conversion, compliance, finance, sales enablement).
- Self-hosted marketplace at `ennio-datatide/ultrapowers` serves all three plugins.

### Other changes

- README rewritten to emphasize the research-driven workflow and user-controlled commits as the key differentiators from upstream.
- Deprecated legacy slash commands removed.
- Plugin homepage points to `datatide.io/ultrapowers` docs.

---

