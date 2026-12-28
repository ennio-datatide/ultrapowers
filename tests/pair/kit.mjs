import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const root = path.resolve(import.meta.dirname, '../..'), PAIR = path.join(root, 'pair/pair.mjs')
export const STORIES = '\n## User Stories\n1. it opens\n'
export function kit(opts = {}) {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pairtest-'))), repo = path.join(t, 'repo'), home = path.join(t, 'home')
  fs.mkdirSync(repo); fs.mkdirSync(home)
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_|CODEX_|PAIR_|GIT_)/.test(k)))
  const env = { ...base, PAIR_HOME: home, FAKE_DIR: t, PAIR_FAKE: path.join(root, 'tests/pair/fake-model.mjs'), GIT_CONFIG_GLOBAL: '/dev/null' }
  const sh = (c, e = {}, cwd = repo) => { const r = spawnSync('/bin/sh', ['-c', c], { cwd, env: { ...env, ...e }, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr } }
  const k = { raw: { env, PAIR }, t, repo, home, sh, agent: (c, cwd) => sh(c, { CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 's1' }, cwd), user: c => sh(c),
    write: (f, s) => { const p = path.join(repo, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s) },
    calls: () => (fs.existsSync(`${t}/calls`) ? fs.readFileSync(`${t}/calls`, 'utf8').trim().split('\n') : []),
    hook: (name, x = {}, host = 'claude', e = {}) => { const r = spawnSync(process.execPath, [PAIR, 'hook', host], { cwd: repo, env: { ...env, ...e }, input: JSON.stringify({ session_id: 's1', cwd: repo, hook_event_name: name, ...x }), encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); return r.stdout ? JSON.parse(r.stdout) : null } }
  sh('git init -qb main && git config user.name t && git config user.email t@t')
  k.write('app.js', 'let a = 1\n'); k.write('user.js', 'let u = 1\n'); sh('git add . && git commit -qm init')
  if (!opts.real) fs.writeFileSync(`${home}/config.json`, JSON.stringify({ budget: { lines: 0, files: 0 }, readings: 3 })) // most tests are about the reading itself, so every change gets one, and long stories fit; { real: true } keeps the real limits
  if (opts.auto) { env.HOME = t; if (opts.auto !== 'unasked') k.hook('UserPromptSubmit', { prompt: `pair yes ${repo}` }) } else {
  const e = spawnSync(process.execPath, [PAIR, 'enroll', repo, ...(opts.test ? ['--test', opts.test] : [])], { env, encoding: 'utf8' }); if (e.status) throw new Error(e.stderr) }
  k.pair = (...a) => { const r = spawnSync(process.execPath, [PAIR, ...a], { env, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr } }
  k.say = p => k.hook('UserPromptSubmit', { prompt: p })
  k.stop = (x = {}) => k.hook('Stop', x)
  k.pre = (tool_name, tool_input, host) => k.hook('PreToolUse', { tool_name, tool_input }, host)
  k.reason = r => r?.hookSpecificOutput?.permissionDecisionReason || r?.reason || ''
  // Performs a tool call the way Claude Code would: ask, act, report.
  k.edit = (f, s) => { if (/specs\/.*-design\.md$/.test(f) && !/NOLIST/.test(s)) s += STORIES; const file_path = path.resolve(repo, f), r = k.pre('Write', { file_path, content: s }); if (k.reason(r)) return { denied: k.reason(r) }; fs.mkdirSync(path.dirname(file_path), { recursive: true }); fs.writeFileSync(file_path, s); return { post: k.hook('PostToolUse', { tool_name: 'Write', tool_input: { file_path, content: s } })?.hookSpecificOutput?.additionalContext || '' } }
  // Another chat: the same tools with its own id. between: what happens while a command runs.
  k.bash = (command, { id = 's1', cwd = repo, between = () => {} } = {}) => {
    const at = { session_id: id, cwd, tool_name: 'Bash', tool_input: { command }, tool_use_id: `t${k.uses = (k.uses || 0) + 1}` }, r = k.hook('PreToolUse', at)
    if (k.reason(r)) return { denied: k.reason(r) }
    if (r?.hookSpecificOutput?.updatedInput) throw new Error('the command was rewritten')
    const x = sh(command, { CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: id }, cwd); between(); return { ...x, post: k.hook(x.code ? 'PostToolUseFailure' : 'PostToolUse', { ...at, tool_response: x.out })?.hookSpecificOutput?.additionalContext || '' }
  }
  k.planPath = m => m.match(/\/\S+\/plan\.md/)[0]
  k.plan = (m, more = '') => k.edit(k.planPath(m), `the plan${more}\n## Done when\n1. it works\n`).post
  return k
}
// Payloads as each app sends them, with this kit's paths filled in.
export function fixtures(host, k) {
  const j = s => JSON.stringify(s).slice(1, -1), text = fs.readFileSync(path.join(root, `tests/pair/fixtures/${host}.json`), 'utf8')
  return JSON.parse(text.replaceAll('$REPO', j(k.repo)).replaceAll('$BIGPATCH', j(big().trim().replace(/^/gm, '+'))).replaceAll('$BIG', j(big())))
}
export const big = (n = 220, x = '') => Array.from({ length: n }, (_, i) => `let v${i} = ${i}${x}`).join('\n') + '\n'
