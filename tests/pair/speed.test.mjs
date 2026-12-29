// A message is never held up: not by what a stopped hook left behind, and not by the number of projects a chat visited.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { kit } from './kit.mjs'
const c = { concurrency: false }, asked = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8'), wait = ms => new Promise(r => setTimeout(r, ms))
const state = k => path.join(k.home, 'state', fs.readdirSync(`${k.home}/state`)[0]), record = (k, id = 's1') => JSON.parse(fs.readFileSync(`${k.home}/sessions/${id}.json`, 'utf8')), took = async fn => { const t = Date.now(); await fn(); return Date.now() - t }
const online = k => k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main')
const GONE = spawnSync('true').pid // a process that has ended
// The same hook, running next to others.
const start = (k, name, x) => { const p = spawn(process.execPath, [k.raw.PAIR, 'hook', 'claude'], { cwd: k.repo, env: k.raw.env, stdio: ['pipe', 'ignore', 'ignore'] }); p.stdin.end(JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: name, ...x })); p.done = new Promise(r => p.on('close', r)); return p }
const lock = (k, holder, age = 0) => { const l = `${k.home}/sessions/s1.json.lock`; fs.mkdirSync(l, { recursive: true }); if (holder) fs.writeFileSync(`${l}/holder`, String(holder)); const t = new Date(Date.now() - age); fs.utimesSync(l, t, t); return l }

test('what a stopped hook of any version left behind holds up no message and no command', c, async () => {
  const k = kit(); online(k); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); const d = state(k)
  for (const x of ['snap-lock', 'index.lock', `index-${GONE}`, `index-${GONE}.lock`]) x === 'snap-lock' ? fs.mkdirSync(`${d}/${x}`) : fs.writeFileSync(`${d}/${x}`, 'half')
  assert.ok(await took(() => k.say('go on')) < 3000); assert.ok(await took(() => k.edit('app.js', 'BUG\n')) < 5000); assert.equal(k.stop().decision, 'block'); assert.match(asked(k), /\+BUG/); assert.ok(!fs.readdirSync(d).some(n => n.startsWith('index-')))
})
test('a kept index that is damaged, or names contents that are gone, is made again', c, () => {
  for (const how of ['damaged', 'gone']) { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.bash('true'); if (how === 'damaged') fs.writeFileSync(`${state(k)}/index`, 'no index'); else { k.sh('git add app.js'); fs.rmSync(`${state(k)}/objects`, { recursive: true, force: true }) } k.edit('b.js', 'BUG\n'); assert.equal(k.stop().decision, 'block', how); assert.match(asked(k), /\+BUG/, how) }
})
test('snapshots at the same time do not disturb each other', c, async () => {
  const k = kit(); k.say('x'); for (let i = 0; i < 300; i++) k.write(`f${i}.js`, `${i}\n`)
  await Promise.all(Array.from({ length: 8 }, (_, i) => start(k, 'PreToolUse', { tool_name: 'Bash', tool_use_id: `p${i}`, tool_input: { command: 'node -e 1' } }).done))
  const trees = fs.readdirSync(`${state(k)}/commands`).map(f => JSON.parse(fs.readFileSync(`${state(k)}/commands/${f}`, 'utf8')).tree); assert.equal(trees.length, 8); assert.equal(new Set(trees).size, 1); assert.equal(k.edit('app.js', 'let a = 3\n').denied, undefined)
})
test('the message is written down next to a lock left behind, with or without a name on it', c, async () => {
  for (const [who, age] of [[GONE, 0], ['', 0], ['', 60000], [process.pid, 60000]]) { const k = kit(); k.say('one'); lock(k, who, age); assert.ok(await took(() => k.say('two')) < 4000, `${who} ${age}`); assert.deepEqual(record(k).prompts.map(p => p.text), ['one', 'two']); assert.ok(!fs.existsSync(`${k.home}/sessions/s1.json.lock`)) }
})
test('many at once on one old lock: nothing is lost', c, async () => {
  const k = kit(); k.say('m0'); lock(k, GONE); await Promise.all(Array.from({ length: 8 }, (_, i) => start(k, 'UserPromptSubmit', { prompt: `m${i + 1}` }).done)); const s = record(k); assert.equal(s.n, 9); assert.equal(new Set(s.prompts.map(p => p.text)).size, 9)
})
test('one that was only paused, and lost its lock, does not write over what came after it', c, async () => {
  let paused = 0
  for (let i = 0; i < 12 && paused < 2; i++) {
    const k = kit(); k.say('one'); const l = `${k.home}/sessions/s1.json.lock`, p = start(k, 'UserPromptSubmit', { prompt: 'slow' }); while (p.exitCode === null && !fs.existsSync(l)) await wait(0)
    p.kill('SIGSTOP'); if (!fs.existsSync(l)) { p.kill('SIGCONT'); await p.done; continue } paused++
    const t = new Date(Date.now() - 60000); fs.utimesSync(l, t, t); k.say('two'); p.kill('SIGCONT'); await p.done; const s = record(k); assert.deepEqual(new Set(s.prompts.map(x => x.text)), new Set(['one', 'two', 'slow'])); assert.equal(s.n, 3)
  }
})
test('a message in a chat that worked in ten projects takes no snapshot and well under a second', c, async t => {
  const k = kit({ auto: true }), dirs = Array.from({ length: 10 }, (_, i) => `${k.t}/all/p${i}`); fs.mkdirSync(`${k.t}/all`); k.hook('UserPromptSubmit', { prompt: `pair yes ${k.t}/all` })
  k.say('x'); for (const d of dirs) { k.sh(`git clone -q . ${d} && git -C ${d} remote remove origin && git -C ${d} config user.name t && git -C ${d} config user.email t@t`); k.edit(`${d}/app.js`, 'let a = 2\n') } k.stop(); k.say('look once')
  assert.equal(record(k).work.length, 10); for (const n of fs.readdirSync(`${k.home}/state`)) fs.rmSync(`${k.home}/state/${n}/index`, { force: true })
  const ms = []; for (let i = 0; i < 5; i++) ms.push(await took(() => k.say('how is it going?'))); ms.sort((a, b) => a - b); t.diagnostic(`ten projects: ${ms.join(', ')} ms`); assert.ok(ms[0] < 1000, `${ms}`)
  assert.ok(!fs.readdirSync(`${k.home}/state`).some(n => fs.existsSync(`${k.home}/state/${n}/index`)))
})
test('secrets are remembered at each message, also without a snapshot', c, () => {
  const k = kit(); online(k); k.write('.gitignore', '.env\n'); k.sh('git add . && git commit -qm i && git push -q origin main'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.say('look once')
  k.write('.env', 'KEY=TOPSECRET\n'); k.say('and now?'); k.sh('mv .env notes.js && git add . && git commit -qm n'); k.edit('app.js', 'let a = 3\n'); k.bash('git commit -qam a'); k.stop(); assert.ok(!(asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')).includes('TOPSECRET')); assert.notEqual(k.bash('git push -q origin main').code, 0)
})
test('the reminder of approved work: until it is online, and again after the next approval', c, () => {
  const k = kit(), hint = () => /approved for push, not published/.test(k.say('and?')?.hookSpecificOutput?.additionalContext || ''); online(k); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.bash('git commit -qam a'); k.stop(); assert.ok(hint()); assert.ok(hint())
  const f = `${state(k)}/state.json`, was = fs.readFileSync(f, 'utf8'); for (const ready of [undefined, true]) { fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(was), ready })); assert.ok(!hint()) } fs.writeFileSync(f, was); assert.ok(hint()) // an older version did not note whose it was, so nobody is reminded
  assert.equal(k.bash('git push -q origin main').code, 0); k.stop(); assert.ok(!hint()); assert.ok(!hint()); k.edit('app.js', 'let a = 3\n'); k.bash('git commit -qam b'); k.stop(); assert.ok(hint())
})
test('notes kept for one project are not lost when another one has findings', c, () => {
  const k = kit({ auto: true }), dirs = ['p0', 'p1'].map(x => `${k.t}/all/${x}`); fs.mkdirSync(`${k.t}/all`); k.hook('UserPromptSubmit', { prompt: `pair yes ${k.t}/all` }); k.say('x'); for (const d of dirs) k.sh(`git clone -q . ${d} && git -C ${d} remote remove origin && git -C ${d} config user.name t && git -C ${d} config user.email t@t`)
  k.edit(`${dirs[0]}/app.js`, 'let a = 2\n'); k.stop(); const f = `${k.home}/state/${fs.readdirSync(`${k.home}/state`).find(n => n.startsWith('p0-'))}/state.json`; fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), say: { s1: { notes: ['odd list'] } } }))
  k.edit(`${dirs[1]}/app.js`, 'BUG\n'); assert.match(k.stop().reason, /found problems/); k.edit(`${dirs[1]}/app.js`, 'let a = 3\n'); assert.match(k.stop().systemMessage, /odd list/); assert.ok(!/odd list/.test(JSON.stringify(k.stop())))
})
