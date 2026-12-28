import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { big, kit } from './kit.mjs'
const c = { concurrency: true }
test('ending a turn starts the review and sends findings back', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = BUG\n'); assert.equal(k.stop().decision, 'block'); k.edit('app.js', 'let a = 3\n')
  assert.match(k.stop().systemMessage, /APPROVED/); assert.equal(k.stop(), null); assert.equal(k.calls().length, 2)
})
test('a written answer gets a fresh look', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); const p = k.stop().reason.match(/\/\S+rebuttal\.md/)[0]; assert.ok(!k.edit(p, 'PROVEN FALSE').denied); assert.match(k.stop().systemMessage, /APPROVED/) })
test('failing tests block before any model is called', c, () => { const k = kit({ test: 'grep -q "= 2" app.js' }); k.say('x'); k.edit('app.js', 'let a = 5\n'); assert.match(k.stop().reason, /Tests failed/); assert.deepEqual(k.calls(), []); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/) })
test('the user\'s earlier edits and secrets stay out of the review', c, () => {
  const k = kit(); k.write('user.js', 'PRIVATE WIP BUG\n'); k.write('prod.env', 'TOKEN=abc\n'); k.say('x'); k.edit('app.js', 'let a = 4\n'); assert.match(k.stop().systemMessage, /APPROVED/)
  assert.ok(!fs.readFileSync(`${k.t}/last-prompt`, 'utf8').includes('PRIVATE WIP')); const f = fs.readFileSync(`${k.t}/last-files`, 'utf8'); assert.ok(!f.includes('prod.env')); assert.ok(f.includes('user.js=let u = 1')); assert.ok(f.includes('app.js=let a = 4'))
})
test('running subagents postpone the review', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); assert.equal(k.hook('Stop', { background_tasks: [{ type: 'subagent', status: 'running' }] }), null) })
test('work from an interrupted turn is still reviewed', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.say('more'); k.edit('user.js', 'BUG\n'); k.say('hello'); assert.equal(k.stop().decision, 'block') })
test('parallel tool calls do not collide', c, async () => { const k = kit(); k.say('x'); const { spawn } = await import('node:child_process'); const rs = await Promise.all([1, 2, 3, 4].map(() => new Promise(ok => { let o = ''; const p = spawn(process.execPath, ['pair/pair.mjs', 'hook', 'claude'], { env: { ...process.env, PAIR_HOME: k.home, PAIR_FAKE: 'x' } }); p.stdout.on('data', d => (o += d)); p.on('close', () => ok(o)); p.stdin.end(JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: `${k.repo}/app.js`, content: 'x' } })) }))); assert.deepEqual(rs, ['', '', '', '']) })
test('messages sent while pair is off never reach the reviewer', c, () => { const k = kit(); k.say('x'); k.say('pair off'); k.say('PRIVATE TALK'); k.say('pair on'); k.say('go'); k.edit('app.js', 'let a = 2\n'); k.stop(); const p = fs.readFileSync(`${k.t}/last-prompt`, 'utf8'); assert.ok(p.includes('go')); assert.ok(!p.includes('PRIVATE TALK')) })
const asked = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8'), flag = (k, n) => fs.writeFileSync(`${k.t}/${n}`, ''), kinds = k => k.calls().map(x => x.split(' ')[1]).join(' ')
test('one full reading, then two checks of the fixes, then the user decides', c, () => {
  const k = kit(); k.say('x'); for (let i = 0; i < 3; i++) { k.edit('app.js', `BUG${i}\n`); assert.equal(k.stop().decision, 'block') }
  assert.equal(kinds(k), 'review recheck recheck'); const m = k.stop().systemMessage; assert.match(m, /NOT APPROVED[\s\S]*Claude asks you/); assert.equal(k.calls().length, 3)
  assert.notEqual(k.say('pair accept').decision, 'block'); assert.equal(k.stop(), null)
})
test('a recheck sees only what changed since the last reading', c, () => { const k = kit(); k.say('x'); k.edit('new.js', 'let first\n'); k.edit('app.js', 'BUG\n'); k.stop(); k.edit('app.js', 'let a = 3\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.ok(asked(k).includes('+let a = 3')); assert.ok(!asked(k).includes('+++ b/new.js')) })
test('something a fix breaks keeps the work open', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); flag(k, 'broke'); k.edit('app.js', 'let a = 3\n'); assert.match(k.stop().reason, /new break/) })
test('a project a session only looked at is not reviewed by it', c, () => {
  const k = kit(), b = `${k.t}/b`; k.sh(`git clone -q . ${b}`); k.pair('enroll', b); const own = { session_id: 's2', cwd: b }; k.hook('UserPromptSubmit', { ...own, prompt: 'y' }); k.bash('echo BUG > app.js', { id: 's2', cwd: b })
  k.say('x'); k.bash(`git -C ${b} log --oneline -1`); k.bash(`cat ${b}/app.js`); assert.equal(k.stop(), null); assert.deepEqual(k.calls(), [])
  assert.equal(k.hook('Stop', own).decision, 'block') // the session that works there gets it read
  const q = kit(), d = `${q.t}/b`; q.sh(`git clone -q . ${d}`); q.pair('enroll', d); q.say('x'); q.edit(`${d}/app.js`, 'BUG\n'); assert.equal(q.stop().decision, 'block') // and so does one that changes it from another folder
})
test('looking at a project leaves no trace: what the user edits there afterwards stays theirs', c, () => {
  const k = kit(), b = `${k.t}/b`; k.sh(`git clone -q . ${b}`); k.pair('enroll', b); const own = { session_id: 's2', cwd: b }; k.hook('UserPromptSubmit', { ...own, prompt: 'y' }); k.hook('Stop', own)
  k.say('x'); k.bash(`cat ${b}/app.js`); k.stop(); fs.writeFileSync(`${b}/user.js`, 'MINE\n'); k.say('now change it'); k.edit(`${b}/app.js`, 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.ok(!asked(k).includes('MINE'))
})
test('looking at a project never starts a plan or a reading for what the user wrote there; sort -o is no look', c, () => {
  const k = kit(), b = `${k.t}/b`; k.sh(`git clone -q . ${b}`); k.pair('enroll', b); const own = { session_id: 's2', cwd: b }; k.hook('UserPromptSubmit', { ...own, prompt: 'y' }); k.hook('Stop', own)
  fs.writeFileSync(`${b}/app.js`, 'let b = 1\nlet a = 1\n'); fs.writeFileSync(`${b}/mine.js`, 'let m\n'.repeat(80)); k.say('x'); assert.equal(k.bash(`cat ${b}/app.js`).post, ''); assert.equal(k.stop(), null); assert.deepEqual(k.calls(), [])
  k.say('y'); fs.writeFileSync(`${b}/auth.js`, 'b\na\n'); k.sh('git add auth.js && git commit -qm a', {}, b); assert.match(k.bash(`sort -o ${b}/auth.js ${b}/auth.js`).post, /auth\.js is a sensitive file/); assert.match(k.stop().systemMessage, /APPROVED/); const p = asked(k); assert.match(p, /\+b/); assert.ok(!p.includes('let m'))
})
test('unchanged code is not read again', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); for (let i = 0; i < 3; i++) assert.equal(k.stop().decision, 'block'); assert.match(k.stop().systemMessage, /NOT APPROVED/); assert.equal(k.calls().length, 1) })
test('a new message does not read the same unapproved work again', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); k.say('thanks'); assert.equal(k.stop().decision, 'block'); assert.equal(kinds(k), 'review') })
test('reviewer down: said plainly, nothing approved', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 6\n'); flag(k, 'down'); assert.match(k.stop().systemMessage, /NOT REVIEWED/); fs.rmSync(`${k.t}/down`); k.say('again'); assert.match(k.stop().systemMessage, /APPROVED/) })
test('committed work is reviewed too, and once', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); assert.equal(k.bash('git commit -qam x').code, 0); assert.equal(k.stop().decision, 'block'); k.edit('app.js', 'let a = 8\n'); k.bash('git commit -qam y'); assert.match(k.stop().systemMessage, /APPROVED/); k.say('next'); assert.equal(k.stop(), null) })
test('a file the user edits between turns is not part of the change', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.write('user.js', 'BUG wip\n'); k.say('more'); k.edit('app.js', 'let a = 3\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.ok(!asked(k).includes('BUG wip')); assert.ok(!fs.readFileSync(`${k.t}/last-files`, 'utf8').includes('BUG wip')) })
test('approved work does not count towards the next small change', c, () => { const k = kit(); for (const f of ['a.js', 'b.js', 'd.js']) { k.say('x'); assert.ok(!k.edit(f, big(30)).denied); assert.match(k.stop().systemMessage, /APPROVED/) } })
test('what a pull brings is not the agent\'s work', c, () => { const k = kit(); k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main && git clone -q ../o.git ../b'); k.sh('git config user.name t; git config user.email t@t; echo BUG > theirs.js && git add . && git commit -qm t && git push -q', {}, `${k.t}/b`); k.say('x'); assert.equal(k.bash('git pull -q').code, 0); assert.ok(fs.existsSync(`${k.repo}/theirs.js`)); assert.equal(k.stop(), null) })
test('advice never blocks and is shown once', c, () => { const k = kit(); flag(k, 'advice'); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED[\s\S]*odd list/); assert.equal(k.stop(), null) })
test('the whole plan is judged when the turn ends', c, () => { const k = kit(); k.say('x'); k.plan(k.edit('n.js', big()).post); flag(k, 'incomplete'); k.edit('n.js', big()); assert.equal(k.stop().decision, 'block'); fs.rmSync(`${k.t}/incomplete`); k.edit('m.js', big()); assert.match(k.stop().systemMessage, /APPROVED/) })
test('newly ignored files leave the review', c, () => { const k = kit(); k.write('gen.js', '1\n'); k.say('x'); k.write('.gitignore', 'gen.js\n'); k.edit('app.js', 'let a = 2\n'); k.write('gen.js', 'BUG\n'); assert.match(k.stop().systemMessage, /APPROVED/) })
test('tests that keep failing end with the user', c, () => { const k = kit({ test: 'false' }); k.say('x'); k.edit('app.js', 'let a = 2\n'); let n = 0; while (k.stop().decision === 'block') assert.ok(++n < 8); assert.equal(n, 5); assert.deepEqual(k.calls(), []) })
test('the snapshot store is emptied when no work is open', c, () => { const k = kit(); const f = `${k.home}/config.json`; fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f)), storeLimit: 1 })); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.agent('git commit -qam x'); k.stop(); k.say('next'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block') })
test('repeating the same code ends the turn but does not use up the readings', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); for (let i = 0; i < 3; i++) k.stop(); k.edit('app.js', 'let a = 3\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.equal(kinds(k), 'review recheck') })
test('a file with secrets waits for the user', c, () => { const k = kit(); k.say('x'); k.edit('.env.production', 'KEY=1\n'); assert.match(k.stop().reason, /\.env\.production/); assert.ok(!asked(k).includes('KEY=1')); assert.match(k.stop().systemMessage, /pair accept/); k.say('pair accept'); assert.equal(k.stop(), null) })
test('an example settings file is ordinary code', c, () => { const k = kit(); k.say('x'); k.edit('.env.example', 'KEY=\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.ok(asked(k).includes('+KEY=')) })
test('a plan nobody builds does not stay open', c, () => { const k = kit(); k.say('x'); k.plan(k.edit('n.js', big()).post); k.stop(); k.say('a question'); k.stop(); k.say('something else'); assert.match(k.edit('z.js', big()).post, /needs a written plan/) })
test('the user\'s private notes are not in the copy', c, () => { const k = kit(); k.write('notes.md', 'PRIVATE\n'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.ok(!fs.readFileSync(`${k.t}/last-files`, 'utf8').includes('PRIVATE')) })
test('a withheld file is named even next to other open points', c, () => { const k = kit(); k.say('x'); k.edit('.env.production', 'KEY=1\n'); for (let i = 0; i < 3; i++) { k.edit('app.js', `BUG${i}\n`); k.stop() } assert.match(k.stop().systemMessage, /bug[\s\S]*\.env\.production/) })
test('a quiet pause is counted per plan', c, () => { const k = kit(); for (const f of ['n.js', 'm.js']) { k.say('x'); k.plan(k.edit(f, big()).post); fs.rmSync(`${k.repo}/${f}`); k.stop(); if (f === 'n.js') { k.say('q'); k.stop() } } k.say('go'); assert.equal(k.edit('m.js', big()).post, '') })

test('tests that pass only thanks to the user\'s own files do not approve', c, () => { const k = kit({ test: 'test ! -f n.js || test -f helper.js' }); k.write('helper.js', 'let h\n'); k.say('x'); k.edit('n.js', 'let n\n'); assert.match(k.stop().reason, /Tests failed/) })
test('installed packages are there when the tests need their own copy', c, () => { const k = kit({ test: 'test -f node_modules/a/i.js && test ! -f user2.js' }); k.write('.gitignore', 'node_modules/\n'); k.write('node_modules/a/i.js', '1\n'); k.sh('git add . && git commit -qm i'); k.write('user2.js', 'wip\n'); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/) })
test('talk while pair is off stays private in a session that had not reached the repo', c, () => {
  const k = kit(), at = { cwd: k.t }; k.hook('UserPromptSubmit', { session_id: 's0', prompt: 'pair off' }); k.hook('UserPromptSubmit', { ...at, prompt: 'PRIVATE TALK' }); k.hook('PostToolUse', { ...at, tool_name: 'AskUserQuestion', tool_input: {}, tool_response: { answers: { q: 'PRIVATE ANSWER' } } }); k.hook('UserPromptSubmit', { session_id: 's0', prompt: 'pair on' })
  k.edit('app.js', 'let a = 2\n'); k.stop(); assert.ok(!/PRIVATE/.test(asked(k)))
})
test('switching off during a review wins, and that reading approves nothing', c, async () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); flag(k, 'slow'); const { spawn } = await import('node:child_process'), stop = () => new Promise(ok => { let o = ''; const p = spawn(process.execPath, [k.raw.PAIR, 'hook', 'claude'], { cwd: k.repo, env: k.raw.env }); p.stdout.on('data', d => (o += d)); p.on('close', () => ok(o)); p.stdin.end(JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: 'Stop' })) })
  const both = [stop(), stop()]; for (let i = 0; i < 100 && !k.calls().length; i++) await new Promise(r => setTimeout(r, 50)); k.say('pair off'); fs.rmSync(`${k.t}/slow`); for (const o of await Promise.all(both)) assert.match(o, /OFF/)
  assert.equal(k.calls().length, 1); assert.ok(!fs.existsSync(`${k.home}/approved`)); assert.match(k.say('pair status').reason, /OFF/)
})
test('the word EPERM in normal output is not a blocked write', c, () => { const k = kit(); k.write('e.md', 'if (e.code === "EPERM") retry /operation not permitted|x/\n'); k.say('x'); assert.equal(k.bash('cat e.md').post, ''); assert.deepEqual(k.calls(), []) })
test('an uncommitted secret file stays hidden under a new name', c, () => {
  const all = k => asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')
  const k = kit(); k.say('x'); k.write('.env.production', 'HUSH=1\n'); k.edit('app.js', 'BUG\n'); k.stop(); k.sh('mv .env.production settings.txt'); k.edit('app.js', 'let a = 3\n'); k.stop(); assert.equal(kinds(k), 'review recheck'); assert.ok(!all(k).includes('HUSH'))
  const q = kit(); q.write('.env.production', 'HUSH=1\n'); q.say('x'); q.sh('mv .env.production settings.txt'); q.edit('app.js', 'let a = 3\n'); q.stop(); assert.equal(q.calls().length, 1); assert.ok(!all(q).includes('HUSH'))
})
test('the user\'s files from between sessions stay out, also when Claude is opened in the folder above', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam x'); k.write('notes.md', 'PRIVATE\n'); k.write('user.js', 'PRIVATE BUG\n')
  const s = { session_id: 's2', cwd: k.t }, i = { ...s, tool_name: 'Write', tool_input: { file_path: `${k.repo}/app.js`, content: 'let a = 3\n' } }; k.hook('UserPromptSubmit', { ...s, prompt: 'y' }); k.hook('PreToolUse', i); k.write('app.js', 'let a = 3\n'); k.hook('PostToolUse', i)
  assert.match(k.hook('Stop', s).systemMessage, /APPROVED/); assert.ok(!(asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')).includes('PRIVATE'))
})
test('an ignored secret, or one made during a plan, stays hidden under a new name', c, () => {
  const all = k => asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')
  for (const f of ['.env', 'secrets/production.pem']) { const k = kit(); k.write('.gitignore', '.env\nsecrets/\n'); k.sh('git add . && git commit -qm i'); k.write(f, 'HUSH=1\n'); k.say('x'); k.edit('app.js', 'let a = 3\n'); k.sh(`mv ${f} settings.txt`); assert.match(k.stop().reason, /settings\.txt/, f); assert.ok(!all(k).includes('HUSH'), f) }
  const q = kit(); q.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main'); q.say('x'); q.plan(q.edit('n.js', big()).post); q.edit('.env', 'HUSH=1\n'); assert.equal(q.bash('mv .env settings.txt').code, 0); q.edit('app.js', 'let a = 2\n'); q.stop(); assert.ok(!all(q).includes('HUSH')); assert.match(q.bash('git add . && git commit -qm s && git push -q origin main').post, /settings\.txt/); assert.ok(!all(q).includes('HUSH'))
})
test('a link in the project does not bring outside files into the copy', c, () => { const k = kit(); fs.writeFileSync(`${k.t}/private.json`, 'HUSH\n'); fs.symlinkSync(`${k.t}/private.json`, `${k.repo}/settings.json`); k.sh('git add . && git commit -qm l'); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/); const f = fs.readFileSync(`${k.t}/last-files`, 'utf8'); assert.ok(!f.includes('HUSH')); assert.ok(f.includes(`settings.json=${k.t}/private.json`)) })
test('only secrets that are still there wait for the user', c, () => {
  const k = kit(); k.say('x'); k.write('.env.production', 'KEY=1\n'); k.edit('app.js', 'BUG\n'); k.stop(); fs.rmSync(`${k.repo}/.env.production`); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/)
  const q = kit(); q.say('x'); q.write('.env.production', 'KEY=1\n'); q.edit('app.js', 'BUG\n'); q.stop(); q.write('.env.production', 'KEY=2\n'); q.edit('app.js', 'let a = 2\n'); assert.match(q.stop().reason, /\.env\.production/); q.say('pair accept'); const d = `${q.home}/approved`; assert.equal(fs.readdirSync(d, { recursive: true }).filter(f => /secret-/.test(f)).length, 1)
})
test('a secret Claude wrote stays hidden when it is renamed in another window right after', c, () => {
  for (const make of [q => q.edit('.env', 'HUSH=1\n'), q => q.bash("echo 'HUSH=1' > .env")]) { const q = kit(); q.say('x'); q.plan(q.edit('n.js', big()).post); make(q); q.sh('mv .env settings.txt'); q.edit('app.js', 'let a = 2\n'); assert.match(q.stop().reason, /settings\.txt/); assert.ok(!(asked(q) + fs.readFileSync(`${q.t}/last-files`, 'utf8')).includes('HUSH')) }
})
