// A version that Pair remembers can be gone from git. No command is blocked by that, and nothing counts as read because of it.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { big, kit } from './kit.mjs'
const c = { concurrency: false }, asked = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8'), diffAsked = k => asked(k).split('\nDIFF\n').at(-1)
const dir = k => path.join(k.home, 'state', fs.readdirSync(`${k.home}/state`)[0]), state = k => JSON.parse(fs.readFileSync(`${dir(k)}/state.json`, 'utf8'))
const online = k => k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main')
const PRUNE = 'git reflog expire --expire=now --all && git gc -q --prune=now', has = (k, id) => k.sh(`git cat-file -e ${id}`, { GIT_OBJECT_DIRECTORY: `${dir(k)}/objects`, GIT_ALTERNATE_OBJECT_DIRECTORIES: `${k.repo}/.git/objects` }).code === 0
const lose = (k, seen = state(k).seen) => { fs.rmSync(`${dir(k)}/objects`, { recursive: true, force: true }); fs.mkdirSync(`${dir(k)}/objects`); assert.ok(!has(k, seen), 'the version read last is still there') }
const limit = (k, n) => { const f = `${k.home}/config.json`; fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f)), storeLimit: n })) }
const fine = x => { assert.equal(x.denied, undefined); assert.ok(!/Pair error|git \S+ failed/.test(x.post), x.post) }

test('the version read last is gone from the store: commands go on, and what nobody read is read', c, () => {
  const k = kit(); online(k); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); lose(k)
  k.say('next'); fine(k.bash('touch new.txt')); fine(k.edit('b.js', 'BUG\n')); assert.equal(k.stop().decision, 'block'); assert.match(diffAsked(k), /\+BUG/); k.sh('git add . && git commit -qm a'); assert.notEqual(k.agent('git push -q origin main').code, 0)
})
test('the version read last was cleared away by git itself, after its commit was replaced', c, () => {
  const k = kit(); online(k); k.sh('echo "let u = 2" > user.js && git commit -qam u'); k.say('x'); k.bash('true'); const { seen } = state(k); k.stop()
  k.sh(`echo "let u = 3" > user.js && git commit -qa --amend -m v && ${PRUNE}`); assert.ok(!has(k, seen)); k.say('next'); fine(k.bash('touch new.txt')); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block')
})
test('committed work that nobody read stays unread when the start is lost, and work that was read stays read', c, () => {
  const k = kit(); online(k); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.write('notes.md', 'only in the store\n'); k.bash('git commit -qam read'); k.stop()
  k.say('more'); k.edit('b.js', 'BUG\n'); k.bash('git add b.js && git commit -qm unread'); lose(k); fine(k.bash('touch new.txt')); assert.equal(k.stop().decision, 'block')
  assert.match(diffAsked(k), /\+BUG/); assert.ok(!/let a = 2/.test(diffAsked(k))); assert.notEqual(k.agent('git push -q origin main').code, 0)
})
test('without anything online, all is read anew when the start is lost', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.edit('b.js', 'BUG\n'); k.bash('git add . && git commit -qm unread'); lose(k)
  fine(k.bash('touch new.txt')); assert.equal(k.stop().decision, 'block'); assert.match(diffAsked(k), /\+BUG/); assert.match(diffAsked(k), /\+let u = 1/)
})
test('open points are not forgotten when the version they were found in is gone', c, () => {
  const k = kit(); online(k); k.say('x'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block'); lose(k, Object.values(state(k).readings)[0].tree); const f = `${k.home}/config.json`; fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f)), budget: { lines: 80, files: 5 } }))
  k.say('go on'); fine(k.edit('b.js', 'let b = 1\n')); assert.equal(k.stop().decision, 'block'); assert.match(diffAsked(k), /\+BUG/); k.sh('git add . && git commit -qm a'); assert.notEqual(k.agent('git push -q origin main').code, 0)
})
test('only a file of the version read last is gone', c, () => {
  const k = kit(); online(k); k.say('x'); k.bash('mkdir d && echo "let d = 1" > d/a.js && git add .'); k.stop(); const { seen } = state(k), blob = k.sh('git rev-parse :d/a.js').out.trim()
  k.sh(`echo "let d = 2" > d/a.js && git add . && ${PRUNE}`); assert.ok(has(k, seen)); assert.ok(!has(k, blob)); k.say('next'); fine(k.bash('touch new.txt')); fine(k.edit('d/a.js', 'BUG\n')); assert.equal(k.stop().decision, 'block'); assert.match(diffAsked(k), /\+BUG/)
})
test('commands that start while another one empties the store are not blocked', c, async () => {
  for (let j = 0; j < 3; j++) {
    const k = kit(); limit(k, 1); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.bash('git commit -qam a'); k.stop(); k.say('next')
    const run = i => new Promise(done => { const p = spawn(process.execPath, [k.raw.PAIR, 'hook', 'claude'], { cwd: k.repo, env: k.raw.env, stdio: ['pipe', 'pipe', 'ignore'] }); let o = ''; p.stdout.on('data', d => (o += d)); p.on('close', () => done(o)); p.stdin.end(JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_use_id: `p${i}`, tool_input: { command: 'node -e 1' } })) })
    for (const o of await Promise.all(Array.from({ length: 6 }, (_, i) => run(i)))) assert.ok(!/"deny"/.test(o), o)
    fine(k.edit('b.js', 'BUG\n')); assert.equal(k.stop().decision, 'block'); assert.match(diffAsked(k), /\+BUG/)
  }
})
test('after the store was emptied, the note about a command names a version that is there', c, () => {
  const k = kit(); limit(k, 1); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.write('notes.md', 'one\n'); k.bash('git commit -qam a'); k.stop(); k.say('next')
  k.bash('true', { between: () => { for (const f of fs.readdirSync(`${dir(k)}/commands`)) { const x = JSON.parse(fs.readFileSync(`${dir(k)}/commands/${f}`, 'utf8')); if (!x.ended) assert.ok(has(k, x.tree), 'gone') } } })
})
// Large work that nobody read, already there when the start is lost. The user made it during the turn, so nobody was asked for a plan yet.
const oldWork = k => { online(k); k.write('notes.md', 'only in the store\n'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.say('more'); k.bash('true'); k.write('old.js', big(300)); k.sh('git add old.js && git commit -qm old'); k.write('old2.js', big(300)) }
const PLAN = /needs a written plan/, plans = x => { fine(x); return PLAN.test(x.post) }
test('old work alone needs no plan after the start was lost, but a large new edit does', c, () => {
  const k = kit(); oldWork(k); lose(k); assert.ok(!plans(k.bash('touch new.txt'))); assert.ok(!plans(k.edit('b.js', 'let b = 1\n'))); assert.ok(state(k).redo)
  assert.ok(plans(k.edit('c.js', big(300)))); k.stop(); assert.match(asked(k), /old\.js/); assert.match(asked(k), /old2\.js/); assert.equal(state(k).redo, undefined)
})
test('the same when the loss is found at the next message, and what the user commits then asks for no plan either', c, () => {
  const k = kit(); oldWork(k); k.stop({ last_assistant_message: 'Shall I go on?' }); lose(k); k.say('yes'); assert.ok(!plans(k.edit('b.js', 'let b = 1\n'))); k.stop({ last_assistant_message: 'And now?' })
  k.write('mine.js', big(300)); k.sh('git add mine.js && git commit -qm mine'); k.say('yes'); assert.ok(!plans(k.edit('b.js', 'let b = 2\n'))); assert.ok(plans(k.edit('c.js', big(300))))
})
test('a large edit during which the start is lost still needs a plan', c, () => {
  const k = kit(); online(k); k.write('notes.md', 'only in the store\n'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.say('more'); k.bash('true')
  const at = { tool_name: 'Write', tool_input: { file_path: `${k.repo}/c.js`, content: big(300) } }; assert.equal(k.hook('PreToolUse', at), null); k.write('c.js', big(300)); lose(k); assert.match(k.hook('PostToolUse', at)?.hookSpecificOutput?.additionalContext || '', PLAN)
})
test('when the version of that moment is lost too, a large new edit still needs a plan', c, () => {
  const k = kit(); oldWork(k); lose(k); k.bash('true'); lose(k, state(k).redo); assert.ok(!plans(k.edit('b.js', 'let b = 1\n'))); assert.ok(plans(k.edit('c.js', big(300))))
})
