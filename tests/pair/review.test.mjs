import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { kit } from './kit.mjs'
const c = { concurrency: true }
test('ending a turn starts the review and sends findings back', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = BUG\n'); assert.equal(k.stop().decision, 'block'); k.edit('app.js', 'let a = 3\n')
  assert.match(k.stop().systemMessage, /APPROVED/); assert.equal(k.stop(), null); assert.equal(k.calls().length, 2)
})
test('unchanged code cannot loop past three rounds', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); for (let i = 0; i < 3; i++) assert.equal(k.stop().decision, 'block'); assert.match(k.stop().systemMessage, /NOT APPROVED/); assert.equal(k.calls().length, 1) })
test('a written answer gets a fresh look', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); const p = k.stop().reason.match(/\/\S+rebuttal\.md/)[0]; assert.ok(!k.edit(p, 'PROVEN FALSE').denied); assert.match(k.stop().systemMessage, /APPROVED/) })
test('failing tests block before any model is called', c, () => { const k = kit({ test: 'grep -q "= 2" app.js' }); k.say('x'); k.edit('app.js', 'let a = 5\n'); assert.match(k.stop().reason, /Tests failed/); assert.deepEqual(k.calls(), []); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/) })
test('the user\'s earlier edits and secrets stay out of the review', c, () => {
  const k = kit(); k.write('user.js', 'PRIVATE WIP BUG\n'); k.write('prod.env', 'TOKEN=abc\n'); k.say('x'); k.edit('app.js', 'let a = 4\n'); assert.match(k.stop().systemMessage, /APPROVED/)
  assert.ok(!fs.readFileSync(`${k.t}/last-prompt`, 'utf8').includes('PRIVATE WIP')); const f = fs.readFileSync(`${k.t}/last-files`, 'utf8'); assert.ok(!f.includes('prod.env')); assert.ok(f.includes('user.js=let u = 1')); assert.ok(f.includes('app.js=let a = 4'))
})
test('reviewer down: nothing approved, commit refused', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 6\n'); fs.writeFileSync(`${k.t}/down`, ''); assert.match(k.stop().systemMessage, /NOT REVIEWED/); assert.match(k.bash('git commit -am x').denied, /refused/) })
test('a new prompt does not hide unreviewed work', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); k.say('thanks'); assert.equal(k.stop().decision, 'block') })
test('edits right after a commit are still reviewed', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = 7\n'); assert.equal(k.bash('git add app.js && git commit -qm ok').code, 0)
  k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block'); k.say('next'); assert.equal(k.stop().decision, 'block')
})
test('running subagents postpone the review', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); assert.equal(k.hook('Stop', { background_tasks: [{ type: 'subagent', status: 'running' }] }), null) })
test('a file the user edits between turns is not part of the change', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.write('user.js', 'BUG wip\n'); k.say('commit it'); assert.equal(k.bash('git add app.js && git commit -qm x').code, 0) })
test('work from an interrupted turn is still reviewed', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.say('more'); k.edit('user.js', 'BUG\n'); k.say('hello'); assert.equal(k.stop().decision, 'block') })
test('newly ignored files leave the review', c, () => { const k = kit(); k.write('gen.js', '1\n'); k.say('x'); k.write('.gitignore', 'gen.js\n'); k.edit('app.js', 'let a = 2\n'); k.write('gen.js', 'BUG\n'); assert.match(k.stop().systemMessage, /APPROVED/); const r = k.agent('git add app.js .gitignore && git commit -qm x'); assert.equal(r.code, 0, r.out) })
test('parallel tool calls do not collide', c, async () => { const k = kit(); k.say('x'); const { spawn } = await import('node:child_process'); const rs = await Promise.all([1, 2, 3, 4].map(() => new Promise(ok => { let o = ''; const p = spawn(process.execPath, ['pair/pair.mjs', 'hook', 'claude'], { env: { ...process.env, PAIR_HOME: k.home, PAIR_FAKE: 'x' } }); p.stdout.on('data', d => (o += d)); p.on('close', () => ok(o)); p.stdin.end(JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: `${k.repo}/app.js`, content: 'x' } })) }))); assert.deepEqual(rs, ['', '', '', '']) })
test('messages sent while pair is off never reach the reviewer', c, () => { const k = kit(); k.say('x'); k.say('pair off'); k.say('PRIVATE TALK'); k.say('pair on'); k.say('go'); k.edit('app.js', 'let a = 2\n'); k.stop(); const p = fs.readFileSync(`${k.t}/last-prompt`, 'utf8'); assert.ok(p.includes('go')); assert.ok(!p.includes('PRIVATE TALK')) })
test('the snapshot store is emptied once nothing is pending', c, () => { const k = kit(); const f = `${k.home}/config.json`, conf = JSON.parse(fs.readFileSync(f)); fs.writeFileSync(f, JSON.stringify({ ...conf, storeLimit: 1 })); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.agent('git commit -qam x'); k.say('next'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block') })
