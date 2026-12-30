// The setup of a computer: windows that open by themselves, helpers that are brought up to date, and no commands for the user.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { tempDir, waitFor } from './temp.mjs'
const ROOT = path.resolve(import.meta.dirname, '../..'), SETUP = path.join(ROOT, 'skills/productivity/claude-code-setup'), S = `${SETUP}/scripts`
const tmp = () => { const t = fs.realpathSync(tempDir('setup-')); fs.mkdirSync(`${t}/bin`); fs.mkdirSync(`${t}/.claude/tools`, { recursive: true }); return t }
const add = (t, name, body) => fs.writeFileSync(`${t}/bin/${name}`, `#!/bin/sh\n${body}\n`, { mode: 0o755 }), read = f => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '')
const wait = async f => { for (let i = 0; i < 100 && !read(f); i++) await new Promise(r => setTimeout(r, 100)); return read(f) }
// The window: "open" hands over the file it was given, which is kept to be read and run.
function window(t, ...a) { add(t, 'open', `for f; do :; done; cp "$f" "${t}/opened"; echo "$f" > "${t}/where"; env | grep -c ^CLAUDE > "${t}/marks"; true`); return spawnSync('/bin/bash', [`${S}/open-window.sh`, ...a], { env: { PATH: `${t}/bin:/usr/bin:/bin`, HOME: t, TMPDIR: t, CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 's1' }, encoding: 'utf8' }) }

test('the window for a key takes two names and never a value, and knows three jobs', () => {
  const t = tmp(); for (const a of [['secret', 'resend', 'sk-live-abc'], ['secret', 'resend;id', 'KEY'], ['secret', 'resend', 'KEY\nid'], ['secret', 'resend', 'KEY', 'value'], ['secret', 'sk-live-abc', 'A_KEY'], ['secret', 'a1b2c3d4e5f6a7b8', 'A_KEY'], ['secret', 'resend', 'JBSWY3DPEHPK3PXP'], ['secret', 'resend', 'JBSWYUNTKJHEGZLO'], ['secret', 'abcdefghijklmnop', 'GMAIL_KEY'], ['secret', 'resend'], ['rm -rf /'], []]) { assert.notEqual(window(t, ...a).status, 0, a.join(' ')); assert.equal(read(`${t}/opened`), '') }
  assert.equal(window(t, 'secret', 'resend', 'RESEND_API_KEY').status, 0); assert.match(read(`${t}/opened`), /add-secret\.sh"? resend RESEND_API_KEY/); assert.equal(window(t, 'secret', '--unattended', 'cron', 'CRON_KEY').status, 0); assert.match(read(`${t}/opened`), /--unattended cron CRON_KEY/); for (const [s, v] of [['auth0', 'AUTH0_CLIENT_SECRET'], ['ghl-api', 'GHL_API_KEY'], ['re-engage', 'RE_API_KEY'], ['cloudflare-r2', 'R2_ACCESS_KEY_ID'], ['google-analytics', 'GOOGLE_APPLICATION_CREDENTIALS']]) assert.equal(window(t, 'secret', s, v).status, 0, v); assert.equal(window(t, 'xcode-license').status, 0); assert.match(read(`${t}/opened`), /sudo xcodebuild -license accept/)
})
test('the window runs the helper without the mark of Claude Code, and leaves no file behind', () => {
  const t = tmp(); fs.writeFileSync(`${t}/.claude/tools/add-secret.sh`, `#!/bin/sh\necho "$@ [$CLAUDECODE]" > ${t}/ran\n`, { mode: 0o755 }); window(t, 'secret', 'resend', 'RESEND_API_KEY'); const f = read(`${t}/where`).trim()
  assert.equal(read(`${t}/marks`), '0\n'); spawnSync('/bin/bash', [f], { env: { PATH: '/usr/bin:/bin', HOME: t, TERM: 'dumb', CLAUDECODE: '1' } }); assert.equal(read(`${t}/ran`), 'resend RESEND_API_KEY []\n'); assert.ok(!fs.existsSync(path.dirname(f)))
})
test('a new Homebrew is on the PATH afterwards, once', { skip: !['/opt/homebrew/bin/brew', '/usr/local/bin/brew'].some(f => fs.existsSync(f)) && 'no Homebrew here' }, () => {
  const t = tmp(); add(t, 'curl', 'echo true'); for (let i = 0; i < 2; i++) { window(t, 'homebrew'); spawnSync('/bin/bash', [read(`${t}/where`).trim()], { env: { PATH: `${t}/bin:/usr/bin:/bin`, HOME: t, TERM: 'dumb' } }) }
  assert.equal(read(`${t}/.zprofile`).match(/brew shellenv/g)?.length, 1); assert.match(spawnSync('/bin/zsh', ['-lc', 'command -v brew'], { env: { PATH: '/usr/bin:/bin', HOME: t }, encoding: 'utf8' }).stdout, /brew/)
})
const PWSH = process.env.PWSH || spawnSync('/bin/sh', ['-c', 'command -v pwsh'], { encoding: 'utf8' }).stdout.trim()
test('on Windows the new window gets to the hidden prompt, and Claude itself does not', { skip: !PWSH && 'no PowerShell here' }, async () => {
  const t = tmp(), mods = `${t}/mods`, env = { PATH: `${t}/bin:/usr/bin:/bin`, HOME: t, LOCALAPPDATA: t, PSModulePath: mods, CLAUDECODE: '1', POWERSHELL_TELEMETRY_OPTOUT: '1' }, run = (...a) => spawnSync(PWSH, ['-NoProfile', '-File', `${S}/cc-secrets.ps1`, ...a], { env, encoding: 'utf8' })
  for (const [n, body] of [['Microsoft.PowerShell.SecretManagement', `function Set-Secret { param($Vault, $Name, $SecureStringSecret) Add-Content "${t}/stored" $Name }`], ['Microsoft.PowerShell.SecretStore', `function Unlock-SecretStore { param($Password) }\nfunction Get-Credential { param($UserName, $Message) [pscredential]::new('x', (ConvertTo-SecureString 'x' -AsPlainText -Force)) }\nfunction Read-Host { param([switch]$AsSecureString, [Parameter(Position=0)]$Prompt) Add-Content "${t}/asked" "$AsSecureString $Prompt"; ConvertTo-SecureString 'x' -AsPlainText -Force }`]]) { fs.mkdirSync(`${mods}/${n}`, { recursive: true }); fs.writeFileSync(`${mods}/${n}/${n}.psm1`, body) }
  add(t, 'powershell.exe', `echo "[$CLAUDECODE] $*" > ${t}/window\nwhile [ "$1" != -File ]; do shift; done\n"${PWSH}" -NoProfile "$@"\necho 1 > ${t}/window-ended`)
  for (const a of [['open', 'set', 'resend', 'sk-live'], ['open', 'set', 'resend', 'KEY', 'value'], ['open', 'set', 'sk-live-abc', 'A_KEY'], ['open', 'set', 'resend', 'JBSWY3DPEHPK3PXP'], ['open', 'set', 'resend', 'JBSWYUNTKJHEGZLO'], ['open', 'set', 'abcdefghijklmnop', 'GMAIL_KEY'], ['open', 'list'], ['open'], ['set', 'resend', 'KEY']]) { const r = run(...a); assert.notEqual(r.status, 0, a.join(' ')); assert.equal(read(`${t}/window`) + read(`${t}/asked`), '') }
  const r = run('open', 'set', 'resend', 'RESEND_API_KEY'); if (r.status === 0) waitFor('the PowerShell window', () => read(`${t}/window-ended`)); assert.equal(r.status, 0, r.stderr); assert.equal(await wait(`${t}/stored`), 'resend/RESEND_API_KEY\n'); assert.match(read(`${t}/window`), /^\[\] -NoExit .*-File \S*cc-secrets\.ps1"? set resend RESEND_API_KEY/); assert.match(read(`${t}/asked`), /^True Value for resend\/RESEND_API_KEY/)
})
// A computer where everything is still to do.
function check(t, system) {
  add(t, 'uname', `echo ${system}`); for (const n of ['brew', 'winget', 'git', 'node', 'jq', 'claude']) add(t, n, n === 'git' ? 'exit 1' : 'echo 1'); add(t, 'gh', '[ "$1" = auth ] && exit 1; echo 1'); add(t, 'envchain', 'echo x'); add(t, 'xcodebuild', 'echo "agree to the license"'); add(t, 'powershell.exe', 'echo no-vault')
  return spawnSync('/bin/bash', [`${S}/check-env.sh`], { env: { PATH: `${t}/bin:/usr/bin:/bin`, HOME: t }, encoding: 'utf8' }).stdout
}
test('nobody is told to run a command', () => {
  const bad = /\b(their|my|your) own (Terminal|PowerShell)|user runs|\brun: |(copy|run|type) this command yourself|exact command (to|for|or)|they can run `|type `\/reload|have them (type|run)/i
  const texts = [...['SKILL.md', 'references/macos.md', 'references/windows.md', 'assets/CLAUDE.user.md'].map(f => [f, read(`${SETUP}/${f}`)]), ['session-start', read(`${ROOT}/hooks/session-start`)]]
  for (const system of ['Darwin', 'MINGW64']) { const t = tmp(); fs.writeFileSync(`${t}/.claude/tools/cc-secrets.ps1`, read(`${S}/cc-secrets.ps1`)); const out = check(t, system); assert.match(out, /github-login: todo/); assert.match(out, /secrets-tool: todo/); texts.push([system, out]) }
  assert.match(check(tmp(), 'MINGW64'), /secrets-tool: todo/); for (const [f, text] of texts) for (const l of text.split('\n')) assert.ok(!bad.test(l), `${f}: ${l.slice(0, 200)}`)
})
test('an older setup gets the new helpers before it counts as up to date', { skip: !['darwin', 'win32'].includes(process.platform) && 'no helpers on this system' }, () => {
  const t = tmp(), mine = process.platform === 'darwin' ? ['add-secret.sh', 'open-window.sh'] : ['cc-secrets.ps1'], put = (f, text) => fs.writeFileSync(`${t}/.claude/tools/${f}`, text, { mode: 0o755 }), record = () => spawnSync(process.execPath, [`${S}/record-setup.mjs`], { env: { ...process.env, HOME: t, USERPROFILE: t }, encoding: 'utf8' }), saved = `${t}/.claude/ultrapowers-user-profile.json`
  put(mine[0], 'echo old\n'); const no = record(); assert.equal(no.status, 1); assert.match(no.stderr, new RegExp(mine[0])); assert.equal(read(saved), ''); if (process.platform === 'darwin') assert.match(check(t, 'Darwin'), /secrets-tool: todo/)
  for (const f of mine) put(f, read(`${S}/${f}`)); assert.equal(record().status, 0); assert.equal(JSON.parse(read(saved)).setupVersion, 3); if (process.platform === 'darwin') assert.match(check(t, 'Darwin'), /secrets-tool: ok/)
})
