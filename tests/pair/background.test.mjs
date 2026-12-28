// A check by the other model runs next to the chat: the hook answers at once, and a second one wakes the chat when there is something to do.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { big, kit } from './kit.mjs'
const c = { concurrency: 2 }, push = 'git push -q origin main', wait = ms => new Promise(r => setTimeout(r, ms)), HOOKS = path.resolve(import.meta.dirname, '../../hooks')
// Every event goes to both processes at the same time, as in the app. now: what the first says, and how long it took. wake: what the second one wakes the chat with, or ''.
function app(o) {
  const k = kit({ auto: true, ...o }), bg = { ...k.raw.env, CLAUDE_CODE_ENTRYPOINT: 'cli', PAIR_TWO: '1' }; let n = 0; k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main')
  const go = (x, more) => new Promise(done => { const t = Date.now(), p = spawn(process.execPath, [k.raw.PAIR, 'hook', 'claude', ...more], { cwd: k.repo, env: bg }); let a = '', b = ''; p.stdout.on('data', d => (a += d)); p.stderr.on('data', d => (b += d)); p.on('close', code => done({ code, a, b, ms: Date.now() - t })); p.stdin.end(JSON.stringify(x)) })
  const event = async (name, x = {}, id = 'a') => { const at = { session_id: id, cwd: k.repo, hook_event_name: name, ...x }, second = go(at, ['later']), first = await go(at, []), r = first.a ? JSON.parse(first.a) : {}; return { ms: first.ms, text: [r.reason, r.systemMessage, r.hookSpecificOutput?.additionalContext, r.hookSpecificOutput?.permissionDecisionReason].filter(Boolean).join('\n'), block: r.decision === 'block', wake: second.then(z => { assert.equal(z.code, z.b ? 2 : 0, z.b); return z.b }) } }
  const slow = on => (on ? fs.writeFileSync(`${k.t}/slow`, '') : fs.rmSync(`${k.t}/slow`, { force: true }))
  const edit = async (f, s) => { const x = { tool_name: 'Write', tool_use_id: `e${++n}`, tool_input: { file_path: path.resolve(k.repo, f), content: s } }; await event('PreToolUse', x); fs.writeFileSync(x.tool_input.file_path, s); return event('PostToolUse', x) }
  const bash = async command => { const x = { tool_name: 'Bash', tool_use_id: `b${++n}`, tool_input: { command } }, p = await event('PreToolUse', x); if (/permission|not published|Nothing was published/.test(p.text) && p.text.includes('started')) return p; const r = k.sh(command, { CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 'a', CLAUDE_CODE_ENTRYPOINT: 'cli' }); return { code: r.code, out: r.out, ...await event(r.code ? 'PostToolUseFailure' : 'PostToolUse', { ...x, tool_response: r.out }) } }
  return { k, event, slow, edit, bash, say: (prompt, id) => event('UserPromptSubmit', { prompt }, id), stop: (x, id) => event('Stop', x, id), jobs: () => k.calls().map(x => x.split(' ')[1]).join(' ') }
}
test('the end of a turn does not wait for the reading, and findings wake the chat', c, async () => {
  const a = app(); await a.say('x'); await a.edit('app.js', 'BUG\n'); a.slow(true); const s = await a.stop(); assert.equal(s.block, false); assert.match(s.text, /checking this in the background/); assert.ok(s.ms < 3000, `${s.ms}`)
  let woke = false; s.wake.then(() => { woke = true }); while (!a.k.calls().length) await wait(30); const more = await a.stop(); assert.equal(await more.wake, ''); assert.ok(!woke); a.slow(false); assert.match(await s.wake, /found problems[\s\S]*bug/); assert.equal(a.jobs(), 'review')
  await a.edit('app.js', 'let a = 2\n'); const t = await a.stop(); assert.equal(await t.wake, ''); assert.match((await a.say('and?')).text, /APPROVED/); assert.ok(!/APPROVED/.test((await a.say('and?')).text)); assert.equal(a.jobs(), 'review recheck')
})
test('findings nobody worked on are said again at once, and the count goes on', c, async () => {
  const a = app(); await a.say('x'); await a.edit('app.js', 'BUG\n'); await (await a.stop()).wake; const s = await a.stop(); assert.ok(s.block); assert.match(s.text, /Nothing changed since these findings/); assert.equal(await s.wake, ''); assert.equal(a.jobs(), 'review')
})
test('a push is refused at once, checked next to the chat, and the chat hears when it may push', c, async () => {
  for (const own of [false, true]) {
    const a = app(); if (own) a.k.sh('mkdir .husky && git config core.hooksPath .husky'); await a.say('x'); await a.edit('app.js', 'let a = 2\n'); await a.bash('git commit -qam w'); a.slow(true); const p = await a.bash(push); assert.match(p.text, /has started and runs on its own/); assert.ok(p.ms < 4000, `${p.ms}`)
    while (!a.k.calls().length) await wait(30); a.slow(false); assert.match(await p.wake, /now approved for push/); const q = await a.bash(push); assert.equal(q.code, 0, q.out); assert.equal(await q.wake, ''); assert.equal(a.jobs(), 'review')
  }
})
test('a push with a problem wakes the chat with it', c, async () => { const a = app(); await a.say('x'); await a.edit('app.js', 'BUG\n'); await a.bash('git commit -qam w'); const p = await a.bash(push); assert.match(await p.wake, /found problems/) })
test('a plan is noted at once, and only points wake the chat', c, async () => {
  for (const bad of [false, true]) {
    const a = app(); await a.say('x'); const plan = (await a.edit('n.js', big())).text.match(/\/\S+\/plan\.md/)[0]; a.slow(true); const p = await a.edit(plan, `the plan ${bad ? 'BADPLAN' : ''}\n## Done when\n1. it works\n`); assert.match(p.text, /start building/); assert.ok(p.ms < 3000, `${p.ms}`); while (!a.k.calls().length) await wait(30); a.slow(false)
    const w = await p.wake; if (bad) assert.match(w, /fix the plan/); else assert.equal(w, ''); const s = await a.stop(); await s.wake; assert.match(fs.readFileSync(`${a.k.t}/last-prompt`, 'utf8'), bad ? /POINTS OF THE OTHER ENGINEER[\s\S]*fix the plan/ : /PLAN\nthe plan/); assert.ok(!/could not be checked/.test((await a.say('and?')).text))
  }
})
test('what the user edits while a reading runs stays theirs', c, async () => {
  const a = app(), k = a.k; await a.say('x'); await a.edit('app.js', 'let a = 2\n'); a.slow(true); const s = await a.stop(); while (!k.calls().length) await wait(30); k.write('mine.js', 'BUG\n'); await a.say('go on'); await a.edit('user.js', 'let u = 2\n'); a.slow(false); assert.equal(await s.wake, '')
  const t = await a.stop(); assert.equal(await t.wake, ''); assert.equal(a.jobs(), 'review review'); assert.ok(!fs.readFileSync(`${k.t}/last-prompt`, 'utf8').includes('mine.js'))
})
test('where nothing can be woken, one process does it all', c, () => {
  const k = kit({ auto: true }); k.say('x'); k.edit('app.js', 'BUG\n'); const at = JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: 'Stop' }), go = (env, ...more) => spawnSync(process.execPath, [k.raw.PAIR, 'hook', 'claude', ...more], { cwd: k.repo, env: { ...k.raw.env, PAIR_TWO: '1', ...env }, input: at, encoding: 'utf8' })
  for (const e of [{}, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }]) { const x = go(e, 'later'); assert.equal(x.status + x.stdout + x.stderr, '0') } assert.match(go({ CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }).stdout, /found problems/)
  const q = kit({ auto: true }); q.say('x'); q.edit('app.js', 'BUG\n'); const alone = spawnSync(process.execPath, [q.raw.PAIR, 'hook', 'claude'], { cwd: q.repo, env: { ...q.raw.env, CLAUDE_CODE_ENTRYPOINT: 'cli' }, input: at.replaceAll(k.repo, q.repo), encoding: 'utf8' }); assert.match(alone.stdout, /found problems/) // installed with sudo: only one process is registered
})
test('the second process starts only for what can need a check', c, () => {
  const k = kit({ auto: true }), t = `${k.t}/bin`; fs.mkdirSync(t); fs.writeFileSync(`${t}/node`, `#!/bin/sh\ncat >/dev/null; echo "$@" >> ${k.t}/ran\n`, { mode: 0o755 }); const ran = (x, env = {}) => { fs.rmSync(`${k.t}/ran`, { force: true }); spawnSync('bash', [`${HOOKS}/pair`, 'later'], { env: { ...k.raw.env, PATH: `${t}:${process.env.PATH}`, CLAUDE_CODE_ENTRYPOINT: 'cli', PAIR_POLICY: '/nope', ...env }, input: JSON.stringify({ session_id: 's', cwd: k.repo, ...x }) }); return fs.existsSync(`${k.t}/ran`) }
  const post = (tool_name, tool_input) => ({ hook_event_name: 'PostToolUse', tool_name, tool_input }); assert.ok(ran({ hook_event_name: 'Stop' })); assert.ok(ran(post('Bash', { command: push }))); assert.ok(ran(post('Write', { file_path: '/x/plan.md', content: '' })))
  assert.ok(!ran(post('Bash', { command: 'ls' }))); assert.ok(!ran(post('Write', { file_path: '/x/a.js', content: '' }))); assert.ok(!ran({ hook_event_name: 'Stop' }, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }))
  const h = JSON.parse(fs.readFileSync(`${HOOKS}/hooks.json`, 'utf8')).hooks; for (const e of ['Stop', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure']) assert.ok(h[e].some(m => m.hooks.some(x => x.command.endsWith('pair later') && x.asyncRewake === true)), e)
})
test('a check reads the folder as it was at the end of the turn, not what another chat began since', c, async () => {
  const a = app(), k = a.k; await a.say('x'); await a.edit('app.js', 'let a = 2\n'); const lock = `${fs.readdirSync(`${k.home}/state`).map(n => `${k.home}/state/${n}`)[0]}/lock`; fs.mkdirSync(lock); fs.writeFileSync(`${lock}/pid`, String(process.pid)); const s = await a.stop(); assert.match(s.text, /background/)
  await a.say('x', 'b'); k.write('user.js', 'BUG\n'); await wait(300); fs.rmSync(lock, { recursive: true }); assert.equal(await s.wake, ''); assert.equal(a.jobs(), 'review'); assert.ok(!fs.readFileSync(`${k.t}/last-files`, 'utf8').includes('BUG'))
})
test('news that arrive while others are being told are told the next time', c, async () => {
  const a = app(), k = a.k, f = `${k.home}/sessions/a.json`; await a.say('x'); const put = t => fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), heard: t })); put(['one']); assert.match((await a.say('and?')).text, /one/); put(['two']); assert.match((await a.stop()).text, /two/); assert.ok(!/one|two/.test((await a.say('and?')).text))
})
