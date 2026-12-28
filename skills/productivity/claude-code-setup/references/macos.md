# macOS setup details

## Package manager: Homebrew

If `brew` is missing, open a window that installs it, because the installer asks for their Mac password:

```bash
bash "<skill dir>/scripts/open-window.sh" homebrew
```

Tell the user: type your Mac password in the window (nothing shows while you type), press Enter when it asks, and say when it is finished. It also adds Homebrew to the PATH. Then run `eval "$(/opt/homebrew/bin/brew shellenv)"` (`/usr/local/bin/brew` on an Intel Mac) in the commands that need `brew` until Claude Code is restarted.

## Xcode license

If any `brew install` fails with "You have not agreed to the Xcode license", open a window for it, then retry when the user says it is done:

```bash
bash "<skill dir>/scripts/open-window.sh" xcode-license
```

This typically appears after a macOS or Xcode update. It needs their Mac password, which they type in that window.

## Core tools

Install only what `check-env.sh` reported missing:

```bash
brew install git node jq gh envchain
```

## Secrets: envchain

envchain stores each secret in the macOS Keychain, grouped by service, and hands a service's secrets to one command at a time.

Install the two bundled helpers. `add-secret.sh` is the only way secrets get stored, and `open-window.sh` opens the window where the user types the value:

```bash
mkdir -p ~/.claude/tools && cp "<skill dir>/scripts/add-secret.sh" "<skill dir>/scripts/open-window.sh" ~/.claude/tools/ && chmod +x ~/.claude/tools/*.sh
```

Store a secret. You open the window, the user pastes the value in it, and it never reaches this conversation:

```bash
~/.claude/tools/open-window.sh secret <service> <VAR_NAME>
```

For a secret that a background job uses while nobody is at the computer (launchd, cron), add `--unattended`: `~/.claude/tools/open-window.sh secret --unattended <service> <VAR_NAME>`. The job cannot answer a password prompt, so that secret is stored without one. Give such secrets their own service name so the interactive ones keep their prompt, and tell the user that the first time the job runs macOS may ask once; for this item only, **Always Allow** is the right answer.

Always use this, never a raw `envchain --set` command. envchain shows the value on screen as it is pasted unless `--noecho` is added, and skips the approval prompt unless `--require-passphrase` is added. Both flags are easy to forget, so the helper always applies them. It also refuses to run from inside Claude Code, from a pipe, or with the secret value on the command line.

Use a secret:

```bash
envchain <service> <command> [args...]
```

Other commands: `envchain --list` shows the services, `envchain --unset <service> <VAR_NAME>` removes one. The items are also visible in the Keychain Access app (search for "envchain").

When the macOS dialog appears, the user should click **Allow**, not **Always Allow**. "Always Allow" removes the approval step for that secret.

Values for the personal instructions template:

- `{{SECRETS_TOOL}}`: envchain (macOS Keychain)
- `{{SECRETS_SET}}`: `~/.claude/tools/open-window.sh secret <service> <VAR_NAME>`
- `{{SECRETS_RUN}}`: `envchain <service> <command>`
- `{{PROJECTS_DIR}}`: `~/Code`
