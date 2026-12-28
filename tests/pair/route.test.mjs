// What Pair says goes to the chat that started it, and only that chat can answer for it. A push hands it to the chat that pushes.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { kit } from './kit.mjs'
const c = { concurrency: 2 }, push = 'git push -q origin main', wait = ms => new Promise(r => setTimeout(r, ms))
const online = o => { const k = kit(o); assert.equal(k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main').code, 0); return k }
const jobs = k => k.calls().map(x => x.split(' ')[1]).filter(x => /^re/.test(x)).join(' '), state = k => path.join(k.home, 'state', fs.readdirSync(`${k.home}/state`).find(n => n.startsWith('repo-')), 'state.json')
// One chat, in this folder or another copy of the project.
const chat = (k, id, cwd = k.repo) => {
  const at = { session_id: id, cwd }, text = r => r?.hookSpecificOutput?.additionalContext || '', me = {
    id, cwd, say: prompt => text(k.hook('UserPromptSubmit', { ...at, prompt })), stop: (x = {}) => { const r = k.hook('Stop', { ...at, ...x }); return r?.reason || r?.systemMessage || '' }, bash: (cmd, x) => k.bash(cmd, { id, cwd, ...x }),
    edit: (f, s, failed) => { const x = { ...at, tool_name: 'Write', tool_input: { file_path: path.join(cwd, f), content: s } }; k.hook('PreToolUse', x); if (!failed) fs.writeFileSync(path.join(cwd, f), s); return text(k.hook(failed ? 'PostToolUseFailure' : 'PostToolUse', x)) },
    pick: a => text(k.hook('PostToolUse', { ...at, tool_name: 'AskUserQuestion', tool_input: {}, tool_response: { answers: { 'What now?': a } } })),
    start: (name, x = {}, env = {}) => { let o = ''; const p = spawn(process.execPath, [k.raw.PAIR, 'hook', 'claude'], { cwd, env: { ...k.raw.env, ...env }, stdio: ['pipe', 'pipe', 'ignore'] }); p.stdout.on('data', y => (o += y)); p.stdin.end(JSON.stringify({ ...at, hook_event_name: name, ...x })); return new Promise(r => p.on('close', () => r(o))) } }
  me.say('work'); return me
}
const two = o => { const k = online(o); return [k, chat(k, 'a'), chat(k, 'b')] }
const menu = m => m.match(/these three options: "([^"]+)", "([^"]+)", "([^"]+)"/).slice(1)
const limit = a => { a.edit('app.js', 'BUG\n'); a.stop(); let m = ''; for (const n of [2, 3]) { a.edit('app.js', `BUG ${n}\n`); m = a.stop() } return menu(m) }

test('a chat that only looked hears nothing, also with a record of an older version', c, () => {
  for (const old of [null, { work: undefined, mine: undefined }, { work: ['HERE'], did: ['HERE'], mine: undefined }]) for (const open of [false, true]) {
    const [k, a, b] = two(), f = `${k.home}/sessions/b.json`; b.bash('git status --short; node -e 1'); if (old) { const s = JSON.parse(fs.readFileSync(f, 'utf8')); fs.writeFileSync(f, JSON.stringify({ ...s, ...old, ...(old.did ? { work: [k.repo], did: [k.repo] } : {}) })) }
    a.edit('app.js', 'BUG\n'); if (open) assert.match(a.stop(), /found problems/); else a.stop({ last_assistant_message: 'Red or blue?' }); const n = k.calls().length
    for (const cmd of ['git log -1', 'node -e 1']) { b.say('and?'); b.bash(cmd); assert.equal(b.stop(), '', `${JSON.stringify(old)} ${open}`) } assert.equal(k.calls().length, n); if (open) assert.match(a.stop(), /Nothing changed since these findings/)
  }
})
test('another chat that works in the same project uses up no check, and is told once', c, () => {
  const [k, a, b] = two(); a.edit('app.js', 'BUG\n'); assert.match(a.stop(), /found problems/); b.edit('b.js', 'let b = 1\n'); const m = b.stop(); assert.match(m, /another chat has a check open here/); assert.ok(!/bug/.test(m)); assert.equal(b.stop(), ''); assert.equal(jobs(k), 'review')
  a.edit('app.js', 'BUG 2\n'); assert.match(a.stop(), /found problems/); assert.equal(b.stop(), ''); a.edit('app.js', 'let a = 2\n'); assert.match(a.stop(), /APPROVED/); assert.equal(jobs(k), 'review recheck recheck')
})
test('the menu counts only in the chat that got it; what the user types counts anywhere', c, () => {
  for (const typed of [false, true]) {
    const [k, a, b] = two(), [accept, more, leave] = limit(a); b.edit('b.js', 'let b = 1\n'); b.stop()
    for (const x of [accept, more, leave]) { assert.equal(b.pick(x), ''); assert.equal(b.say(x), '') } assert.equal(Object.values(JSON.parse(fs.readFileSync(state(k), 'utf8')).readings)[0].capped, true)
    if (typed) assert.match(b.say('pair accept'), /accepted/); else assert.match(a.pick(accept), /accepted/); assert.deepEqual(JSON.parse(fs.readFileSync(state(k), 'utf8')).readings, {})
  }
})
test('a push takes the open points to the chat that pushes', c, () => {
  const [k, a, b] = two(), [accept] = limit(a); a.bash('git add -A && git commit -qm w'); assert.match(b.bash(push).post, /NOT APPROVED/); assert.equal(a.stop(), ''); assert.equal(a.pick(accept), ''); assert.match(b.pick(accept), /accepted/); assert.equal(b.bash(push).code, 0); assert.equal(jobs(k), 'review recheck recheck')
})
test('the reminder of approved work and what was kept for later stay with their chat', c, () => {
  const [k, a, b] = two(); fs.writeFileSync(`${k.t}/advice`, ''); b.edit('b.js', 'let b = 1\n'); b.stop(); a.edit('app.js', 'let a = 2\n'); a.bash('git add -A && git commit -qm w'); assert.match(a.bash(push).post, /now approved/)
  assert.equal(b.say('and?'), ''); assert.equal(b.stop(), ''); assert.match(a.say('and?'), /approved for push/); assert.match(a.stop(), /odd list/); assert.equal(a.stop(), '')
})
test('a chat that made no change and only pushed gets its notes and its reminder, and does not read what others are doing', c, () => {
  for (const auto of [false, true]) {
    const [k, a, b] = two({ auto }); if (auto) k.sh('mkdir .husky && git config core.hooksPath .husky'); fs.writeFileSync(`${k.t}/advice`, ''); a.edit('app.js', 'let a = 2\n'); a.bash('git add -A && git commit -qm w'); a.stop({ last_assistant_message: 'Publish?' })
    const p = b.bash(push); assert.match(p.post || p.denied, /now approved/); assert.match(b.say('and?'), /approved for push/); a.edit('user.js', 'BUG\n'); a.stop({ last_assistant_message: 'Red or blue?' }); assert.match(b.stop(), /odd list/); assert.equal(b.stop(), ''); assert.equal(jobs(k), 'review', `${auto}`); assert.match(a.stop(), /found problems/)
  }
})
test('a full reading the user asked for starts in that chat', c, () => {
  const [k, a, b] = two(); a.edit('app.js', 'let a = 2\n'); a.stop(); assert.match(a.say('pair reread'), /new full reading/); b.edit('b.js', 'let b = 1\n'); assert.match(b.stop(), /another chat/); assert.equal(jobs(k), 'review'); assert.match(a.stop(), /APPROVED/); assert.equal(jobs(k), 'review review')
})
test('an open reading from an older version goes to the first chat that works there', c, () => {
  const [k, a, b] = two(); a.edit('app.js', 'BUG\n'); a.stop(); fs.rmSync(`${k.home}/chats`, { recursive: true }); b.bash('node -e 1'); assert.equal(b.stop(), ''); b.edit('b.js', 'let b = 1\n'); assert.match(b.stop(), /found problems/); assert.equal(jobs(k), 'review recheck'); assert.equal(a.stop(), '')
})
test('an edit that failed is no work', c, () => {
  const [k, a, b] = two(); a.edit('app.js', 'BUG\n'); a.stop({ last_assistant_message: 'Red or blue?' }); b.edit('user.js', 'x\n', true); assert.equal(b.stop(), ''); assert.equal(jobs(k), ''); assert.match(a.stop(), /found problems/)
})
test('work that waits over a question belongs to its chat, until somebody else had it read', c, () => {
  const [k, a, b] = two(); b.edit('b.js', 'let b = 1\n'); b.stop(); a.edit('app.js', 'let a = 2\n'); a.stop({ last_assistant_message: 'Publish?' }); b.say('how?'); assert.equal(b.stop(), ''); assert.equal(jobs(k), 'review')
  b.bash('git add -A && git commit -qm w'); assert.match(b.bash(push).post, /now approved/); const n = jobs(k); b.edit('b.js', 'BUG\n'); a.say('yes'); assert.equal(a.stop(), ''); assert.equal(jobs(k), n); assert.match(b.stop(), /found problems/)
})
test('a push from another copy of the project takes the reading from the first one', c, () => {
  const [k, a] = two(); a.edit('app.js', 'BUG\n'); a.stop(); let m = ''; for (const n of [2, 3]) { a.edit('app.js', `BUG ${n}\n`); m = a.stop() } a.bash('git commit -qam w && git worktree add -q ../wt -b w'); const b = chat(k, 'b', `${k.t}/wt`)
  assert.match(b.bash('git push -q origin w').post, /NOT APPROVED/); assert.equal(jobs(k), 'review recheck recheck'); for (const x of menu(m)) assert.equal(a.pick(x), ''); assert.equal(a.stop(), '')
  b.edit('app.js', 'let a = 9\n'); b.pick(menu(m)[1]); b.bash('git commit -qam f'); assert.match(b.bash('git push -q origin w').post, /now approved/); assert.equal(a.pick(menu(m)[0]), ''); assert.equal(a.stop(), '')
})
test('a reading that another copy takes over while it runs says nothing and approves nothing', c, async () => {
  const [k, a] = two(); a.edit('app.js', 'BUG\n'); a.bash('git commit -qam w && git worktree add -q ../wt -b w'); const b = chat(k, 'b', `${k.t}/wt`); fs.writeFileSync(`${k.t}/slow`, ''); const end = a.start('Stop'); while (!k.calls().length) await wait(30)
  const sent = b.start('PreToolUse', { tool_name: 'Bash', tool_use_id: 'z', tool_input: { command: 'git push -q origin w' } }); await sent; k.sh('git push -q origin w', { CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 'b' }, `${k.t}/wt`); const told = b.start('PostToolUseFailure', { tool_name: 'Bash', tool_use_id: 'z', tool_input: { command: 'git push -q origin w' } })
  while (k.calls().length < 2) await wait(30); fs.rmSync(`${k.t}/slow`); const [x, y] = await Promise.all([end, told]); assert.ok(!/bug/.test(x), x); assert.match(y, /found problems/)
})
test('a push that did not name its chat is taken only by the command that made it', c, () => {
  const req = (k, between) => { const x = { tool_name: 'Bash', tool_use_id: 'z', tool_input: { command: push } }, pre = id => k.hook('PreToolUse', { ...x, session_id: id, tool_use_id: `z${id}` }), post = id => k.hook('PostToolUseFailure', { ...x, session_id: id, tool_use_id: `z${id}` })?.hookSpecificOutput?.additionalContext || ''; return between(pre, () => k.sh(push, { CODEX_SANDBOX: '1', CLAUDE_CODE_SESSION_ID: '' }), post) }
  const ready = () => { const [k, a, b] = two(); a.edit('app.js', 'BUG\n'); a.bash('git commit -qam w'); return [k, a, b] }
  { const [k, , b] = ready(); assert.match(req(k, (pre, go, post) => { pre('a'); assert.notEqual(go().code, 0); assert.equal(b.bash('ls').post, ''); return post('a') }), /found problems/) }
  { const [k] = ready(); req(k, (pre, go, post) => { pre('a'); pre('b'); go(); assert.equal(post('a'), ''); assert.equal(post('b'), '') }); assert.equal(jobs(k), '') }
  { const [k, a, b] = ready(); req(k, (pre, go) => go()); k.sh('git checkout -qb other HEAD~1'); assert.equal(b.bash('node -e 1').post, ''); assert.equal(b.bash('git push -q origin other').post, ''); assert.equal(jobs(k), '') }
})
// Slows one hook down right after it read a file, as when the computer is busy.
const slow = (k, file, ms = 1500) => { const f = `${k.t}/slow-${ms}.cjs`; fs.writeFileSync(f, `const fs = require('fs'), was = fs.readFileSync; let n = 0; fs.readFileSync = (p, ...a) => { const x = was(p, ...a); if (${file}.test(String(p)) && !n++) { fs.writeFileSync('${k.t}/there', ''); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${ms}) } return x }`); return { NODE_OPTIONS: `--require ${f}` } }
test('a hook that read the state before a push does not bring the former owner or its points back', c, async () => {
  const [k, a, b] = two(); fs.writeFileSync(`${k.t}/advice`, ''); a.edit('app.js', 'let a = 2\n'); b.bash('git commit -qam w'); const late = a.start('UserPromptSubmit', { prompt: 'and?' }, slow(k, '/state.json$/')); while (!fs.existsSync(`${k.t}/there`)) await wait(20)
  assert.match(b.bash(push).post, /now approved/); await late; const s = JSON.parse(fs.readFileSync(state(k), 'utf8')); assert.deepEqual(Object.values(s.ready).map(x => x.chat), ['b']); assert.deepEqual(s.readings, {}); assert.match(b.stop(), /odd list/)
})
test('a menu answer that comes late does not count after another chat pushed', c, async () => {
  const [k, a, b] = two(), [accept] = limit(a); a.bash('git commit -qam w'); const late = a.start('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: {}, tool_response: { answers: { 'What now?': accept } } }, slow(k, '/sessions.a.json$/', 5000)); while (!fs.existsSync(`${k.t}/there`)) await wait(20)
  assert.match(b.bash(push).post, /NOT APPROVED/); assert.ok(!/accepted/.test(await late)); assert.notEqual(b.bash(push).code, 0); assert.match(b.pick(accept), /accepted/); assert.equal(b.bash(push).code, 0)
})
test('hooks of many chats at once lose nothing of each other', c, async () => {
  const k = online(), all = Array.from({ length: 8 }, (_, i) => chat(k, `c${i}`)); k.edit('app.js', 'let a = 2\n')
  await Promise.all(all.map((x, i) => x.start('PreToolUse', { tool_name: 'Bash', tool_use_id: `p${i}`, tool_input: { command: 'node -e 1' } }))); const busy = JSON.parse(fs.readFileSync(state(k), 'utf8')).busy; for (const x of all) assert.ok(busy[x.id], x.id)
})
test('a decision for one project counts next to a reminder for another', c, () => {
  const k = online(), d = `${k.t}/zz`; k.sh(`git clone -q ../o.git ${d} && git -C ${d} config user.name t && git -C ${d} config user.email t@t`); assert.equal(k.pair('enroll', d).code, 0); const a = chat(k, 'a'), z = chat(k, 'a', d); a.edit('app.js', 'let a = 2\n'); a.stop(); const x = limit(z); assert.match(a.say('and?'), /approved for push/); assert.match(a.say(x[0]), /accepted/)
})
test('a chat that changed nothing does not turn the unfinished work of another one into the work of the user', c, () => {
  const [k, a, b] = two(); a.edit('app.js', 'BUG\n'); a.stop(); b.bash('node -e 1'); b.stop(); a.edit('b.js', 'let b = 1\n'); assert.match(a.stop(), /found problems/); assert.equal(jobs(k), 'review recheck')
  const [q, x, y] = two(); x.bash('node -e 1'); y.bash('node -e 1'); x.stop(); y.stop(); q.write('mine.js', 'BUG\n'); x.edit('app.js', 'let a = 2\n'); assert.match(x.stop(), /APPROVED/); assert.ok(!fs.readFileSync(`${q.t}/last-prompt`, 'utf8').includes('mine.js'))
})
test('a push without the work another chat has not committed yet leaves that work waiting', c, () => {
  const [k, a, b] = two(); b.edit('b.js', 'let b = 1\n'); b.bash('git add b.js && git commit -qm b'); a.edit('app.js', 'BUG\n'); a.stop({ last_assistant_message: 'Red or blue?' }); assert.match(b.bash(push).post, /now approved/); a.say('red'); assert.match(a.stop(), /found problems/); assert.equal(jobs(k), 'review review')
})
test('a full reading asked for in another chat than the one before starts there', c, () => {
  const [k, a, b] = two(); a.edit('app.js', 'let a = 2\n'); a.stop(); b.say('pair reread'); assert.equal(a.stop(), ''); assert.match(b.stop(), /APPROVED/); assert.equal(jobs(k), 'review review')
})
test('accepting by typing it in another chat leaves the notes and the reminder where they belong', c, () => {
  const [k, a, b] = two(); fs.writeFileSync(`${k.t}/advice`, ''); limit(a); assert.match(b.say('pair accept'), /accepted/); assert.equal(b.say('and?'), ''); assert.equal(b.stop(), ''); assert.match(a.say('and?'), /approved for push/); assert.match(a.stop(), /odd list/)
})
test('each approved version reminds its own chat, also when the branch changes in between', c, () => {
  const [, a, b] = two(); a.bash('git checkout -qb one'); a.edit('app.js', 'let a = 2\n'); a.bash('git commit -qam a'); a.stop(); b.bash('git checkout -q main && git checkout -qb two'); b.edit('b.js', 'let b = 1\n'); b.bash('git add . && git commit -qm b'); b.stop()
  assert.equal(a.say('and?'), ''); assert.match(b.say('and?'), /approved for push/); b.bash('git checkout -q one'); assert.equal(b.say('and?'), ''); assert.match(a.say('and?'), /approved for push/)
})
test('work that was read is not waiting any more when another chat changes the same file again', c, () => {
  const [k, a, b] = two(); a.edit('app.js', 'let a = 2\n'); a.stop({ last_assistant_message: 'Publish?' }); b.bash('git commit -qam w'); assert.match(b.bash(push).post, /now approved/); b.edit('app.js', 'BUG\n'); a.say('yes'); assert.equal(a.stop(), ''); assert.equal(jobs(k), 'review'); assert.match(b.stop(), /found problems/)
})
test('a chat that only pushed, and got points, does not read what another one has not committed', c, () => {
  const [k, a, b] = two(); a.edit('app.js', 'BUG\n'); a.bash('git commit -qam w'); a.edit('user.js', 'let mine = 1\n'); a.stop({ last_assistant_message: 'Red or blue?' }); assert.match(b.bash(push).post, /found problems/); const n = jobs(k); assert.equal(b.stop(), ''); assert.equal(jobs(k), n)
  b.edit('app.js', 'let a = 3\n'); assert.match(b.stop(), /APPROVED/)
})
