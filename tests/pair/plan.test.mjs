import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { kit, big } from './kit.mjs'
const c = { concurrency: true }, asked = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8'), flag = (k, n) => fs.writeFileSync(`${k.t}/${n}`, ''), DONE = '\n## Done when\n1. it opens\n'
const real = () => kit({ real: true }), online = k => k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main')
test('a big edit is never refused, and one note asks for one plan', c, () => {
  const k = kit(); k.say('build it'); const e = k.edit('new.js', big()); assert.ok(!e.denied); assert.match(e.post, /needs a written plan \(220 changed lines\)[\s\S]*Nothing is locked/); assert.equal(k.edit('b.js', big()).post, ''); assert.deepEqual(k.calls(), [])
  const p = k.planPath(e.post); assert.match(k.edit(p, 'x').post, /Done when/); assert.match(k.edit(p, `## Done when\n${'1. a\n'.repeat(11)}`).post, /it has 11/); assert.equal(k.calls().length, 0)
  assert.match(k.edit(p, 'plan' + DONE).post, /agrees with the plan/); assert.deepEqual(k.calls(), ['codex check']); k.stop(); assert.match(asked(k), /PLAN\nplan\n## Done when/)
})
test('the points of the one check join the plan, and stay when it changes', c, () => {
  const k = kit(); k.say('x'); const p = k.planPath(k.edit('n.js', big()).post); assert.match(k.edit(p, 'BADPLAN' + DONE).post, /part of the plan now[\s\S]*- fix the plan/)
  assert.match(k.edit(p, 'better' + DONE).post, /not checked again/); assert.equal(k.calls().length, 1); k.stop(); assert.match(asked(k), /PLAN\nbetter[\s\S]*ALSO REQUIRED[^\n]*\n- fix the plan/)
})
test('no command is rewritten or held, before or after a plan', c, () => {
  const k = kit(); k.say('x'); assert.equal(k.bash('echo "let v" > v.js').code, 0); assert.equal(fs.readFileSync(`${k.repo}/v.js`, 'utf8'), 'let v\n')
  assert.match(k.bash(`seq 300 > n.js && git add -A && git commit -qm all`).post, /needs a written plan \(30\d changed lines\)/); assert.equal(k.bash('printf "%s" "it\'s \\"ok\\""').out, 'it\'s "ok"')
})
test('one line in a sensitive file, written and committed in the terminal, gets the note and the reading', c, () => {
  const k = real(); k.say('x'); assert.match(k.bash('mkdir db && echo "drop" > db/auth.sql && git add . && git commit -qm s').post, /db\/auth\.sql is a sensitive file/); assert.match(k.stop().systemMessage, /APPROVED[\s\S]*without a written plan/); assert.deepEqual(k.calls(), ['codex review'])
})
test('a package is read, but needs no written plan', c, () => { const k = real(); k.say('x'); assert.equal(k.edit('package.json', '{}\n').post, ''); assert.ok(!/without a written plan/.test(k.stop().systemMessage)); assert.deepEqual(k.calls(), ['codex review']) })
test('small steps that add up get the note; documents need nothing', c, () => {
  const k = real(); k.say('x'); assert.ok(!k.edit('README.md', big(500)).post); assert.equal(k.edit('a.js', big(150)).post, ''); assert.match(k.edit('b.js', big(60)).post, /210 changed lines/)
  const q = kit(); q.say('x'); assert.match(q.edit('skills/a/SKILL.md', big()).post, /needs a written plan/); const z = kit(); z.say('x'); assert.equal(z.edit('docs/soft-skills/a.md', big()).post, '')
})
test('replacing, reordering or deleting a long file counts what is gone', c, () => {
  for (const [text, cmd] of [['x\n'], [big().trim().split('\n').reverse().join('\n') + '\n'], ['', 'rm long.js']]) { const k = kit(); k.write('long.js', big()); k.sh('git add . && git commit -qm l'); k.say('x'); assert.match((cmd ? k.bash(cmd) : k.edit('long.js', text)).post, /changed lines/) }
})
test('a new page brings three directions for the user to choose from in a menu', c, () => { const k = kit(); flag(k, 'design'); k.say('new page'); const m = k.plan(k.edit('p.tsx', big()).post); assert.match(m, /question menu[\s\S]*2\. B: look B/); assert.equal(k.edit('p.tsx', big()).post, ''); assert.equal(k.say('pair pick 2'), null) })
test('Codex away during the check holds nothing, and the closing message says so', c, () => { const k = kit(); flag(k, 'down'); k.say('x'); assert.match(k.plan(k.edit('n.js', big()).post), /could not be checked/); fs.rmSync(`${k.t}/down`); assert.match(k.stop().systemMessage, /APPROVED[\s\S]*plan could not be checked/) })
test('a finished plan closes at the next message; an unfinished one stays', c, () => {
  const k = kit(); k.say('x'); k.plan(k.edit('n.js', big()).post); k.edit('n.js', 'BUG\n' + big()); assert.equal(k.stop().decision, 'block'); k.say('go on'); assert.equal(k.edit('n.js', big()).post, '')
  assert.match(k.stop().systemMessage, /APPROVED/); k.say('another thing'); assert.equal(k.edit('app.js', 'let a = 5\n').post, ''); assert.match(k.edit('z.js', big()).post, /needs a written plan/)
})
test('what an older version kept counts as no plan', c, () => {
  for (const phase of ['locked', 'await-draft', 'await-merge', 'await-pick', 'await-spec', 'await-user']) { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); const f = path.join(k.home, 'state', fs.readdirSync(`${k.home}/state`)[0], 'state.json'), s = JSON.parse(fs.readFileSync(f, 'utf8')); delete s.busy; fs.writeFileSync(f, JSON.stringify({ ...s, phase, spec: 'docs/ultrapowers/specs/a-design.md', planText: 'old', building: true, planRounds: 3 })); assert.ok(!k.edit('app.js', 'let a = 3\n').denied); assert.match(k.stop().systemMessage, /APPROVED/, phase); assert.match(asked(k), /small change, no plan/) }
})
test('messages from before the repo was touched are not sent; an empty repo works', c, () => {
  const k = kit(); for (const prompt of ['SECRET CHAT', 'fix the repo']) k.hook('UserPromptSubmit', { cwd: '/tmp', prompt }); k.plan(k.edit('n.js', big()).post); assert.ok(!asked(k).includes('SECRET CHAT')); assert.ok(asked(k).includes('fix the repo'))
  const q = kit(); q.sh('git rm -rq . && git commit -qm empty'); q.say('x'); assert.match(q.plan(q.edit('n.js', big()).post), /agrees/)
})

// ---- when it is read, and whose work it is
test('small work is read when it goes out, not before', c, () => {
  const k = real(); online(k); k.say('x'); for (const n of [2, 3]) { k.edit('app.js', `let a = ${n}\n`); assert.equal(k.stop(), null); k.say('more') } assert.deepEqual(k.calls(), [])
  k.bash('git commit -qam s'); assert.match(k.bash('git push -q origin main').post, /now approved/); assert.deepEqual(k.calls(), ['codex review']); assert.match(asked(k), /\+let a = 3/); assert.equal(k.bash('git push -q origin main').code, 0)
})
test('small unread work with a mistake does not go out', c, () => { const k = real(); online(k); k.say('x'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop(), null); k.bash('git commit -qam s'); assert.match(k.bash('git push -q origin main').post, /found problems/); assert.notEqual(k.sh('git rev-parse main').out, k.sh('git -C ../o.git rev-parse main').out) })
test('one check of the repairs, counted over the end of a turn and a push, then the user decides', c, () => {
  const k = real(); online(k); k.say('x'); k.edit('n.js', 'BUG\n' + big(100)); assert.equal(k.stop().decision, 'block'); k.edit('n.js', 'BUG 2\n' + big(100)); k.bash('git add . && git commit -qm n'); assert.match(k.bash('git push -q origin main').post, /exactly these three options/); assert.equal(k.calls().length, 2)
  k.edit('n.js', big(100)); assert.match(k.stop().reason || '', /three options/); assert.equal(k.calls().length, 2)
})
test('a one-line repair of a big change is still checked', c, () => { const k = real(); k.say('x'); k.edit('n.js', 'BUG\n' + big(100)); k.stop(); k.edit('n.js', big(100)); assert.match(k.stop().systemMessage, /APPROVED/); assert.equal(k.calls().length, 2) })
test('a turn that ends with a question, or with something still running, is read later', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop({ last_assistant_message: 'Shall the total include tax?' }), null); assert.equal(k.stop({ background_tasks: [{ type: 'shell', status: 'running' }] }), null); assert.deepEqual(k.calls(), []); k.say('yes'); assert.equal(k.stop({ last_assistant_message: 'Done.' }).decision, 'block')
})
test('a reading the user asks for comes also for small work, in a chat that did not do it', c, () => {
  const k = real(); k.say('x'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop(), null); const own = { session_id: 's2' }; k.hook('UserPromptSubmit', { ...own, prompt: 'hello' }); assert.match(k.hook('UserPromptSubmit', { ...own, prompt: 'pair reread' }).hookSpecificOutput.additionalContext, /full reading/); assert.equal(k.stop(own).decision, 'block'); assert.deepEqual(k.calls(), ['codex review'])
})
test('a chat that only looks starts nothing and uses up nothing, also while another one works', c, () => {
  const k = kit(), s2 = { id: 's2' }, end = () => k.stop({ session_id: 's2' }); k.say('build'); k.hook('UserPromptSubmit', { session_id: 's2', prompt: 'how is it going?' })
  k.edit('app.js', 'BUG\n'); k.bash('npm --version; git log --oneline -1; node -e 1', { ...s2, between: () => k.edit('b.js', 'BUG\n') }); assert.equal(end(), null)
  k.bash('echo BUG > c.js', { between: () => k.bash('node -e 1', s2) }); assert.equal(end(), null); assert.deepEqual(k.calls(), []); assert.equal(k.stop().decision, 'block'); assert.equal(k.calls().length, 1)
  const slow = k.bash('echo BUG2 > c.js', { between: () => { k.bash('node -e 1', s2); end() } }); assert.equal(slow.code, 0); assert.equal(end(), null); assert.equal(k.calls().length, 1)
})
test('after a chat that only looked, what the user writes stays theirs in the build of another one', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.bash('git commit -qam a'); k.stop()
  k.hook('UserPromptSubmit', { session_id: 's2', prompt: 'look' }); k.bash('cat app.js; node -e 1', { id: 's2' }); k.stop({ session_id: 's2' }); k.write('user.js', 'MINE\n'); k.say('build'); k.edit('app.js', 'let a = 3\n'); k.stop(); assert.match(asked(k), /\+let a = 3/); assert.ok(!(asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')).includes('MINE'))
})
test('what a command left running writes later is read at the next end', c, () => {
  const k = kit(); k.say('x'); const at = { tool_name: 'Bash', tool_use_id: 'bg', tool_input: { command: 'sh gen.sh', run_in_background: true } }; k.hook('PreToolUse', at); k.hook('PostToolUse', { ...at, tool_response: { backgroundTaskId: 'b1' } })
  const on = { background_tasks: [{ type: 'shell', status: 'running' }] }; assert.equal(k.stop(on), null); k.write('auth.js', 'BUG\n'); assert.equal(k.stop(on), null); assert.deepEqual(k.calls(), []); assert.equal(k.stop().decision, 'block'); k.edit('auth.js', 'x\n'); assert.match(k.stop().systemMessage, /APPROVED[\s\S]*without a written plan/)
})
test('two chats whose pushes are refused at the same time each get their own answer', c, () => {
  const k = kit(); online(k); k.say('x'); k.edit('app.js', 'BUG\n'); k.bash('git commit -qam bug'); const one = k.agent('git push -q origin main'), other = k.sh('git push -q origin HEAD:look', { CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 's2' }); assert.ok(one.code && other.code); assert.equal(fs.readdirSync(`${k.home}/wanted`).length, 2)
  const after = id => k.hook('PostToolUseFailure', { session_id: id, tool_name: 'Bash', tool_input: { command: 'git push' }, error: 'refused' })?.hookSpecificOutput?.additionalContext || ''
  assert.equal(after('s3'), ''); assert.match(after('s2'), /found problems/); assert.equal(fs.readdirSync(`${k.home}/wanted`).length, 1); assert.match(after('s1'), /found problems/)
})

test('after finished work, what the user edits stays theirs when the same chat only answers a question', c, () => {
  for (const command of ['', 'cat app.js']) {
    const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.bash('git commit -qam a'); assert.match(k.stop().systemMessage, /APPROVED/); const n = k.calls().length; k.write('auth.js', 'MINE\n'); k.say('how does it work?'); if (command) k.bash(command)
    assert.equal(k.stop(), null); assert.equal(k.calls().length, n); k.say('go on'); k.edit('app.js', 'let a = 3\n'); k.stop(); assert.match(asked(k), /\+let a = 3/); assert.ok(!(asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')).includes('MINE'))
  }
})
test('a chat that only looked leaves the work of another one, which waits for an answer, to be read', c, () => {
  const k = kit(); k.say('x'); k.hook('UserPromptSubmit', { session_id: 's2', prompt: 'look' }); k.bash('node -e 1', { id: 's2' }); k.edit('app.js', 'BUG\n'); assert.equal(k.stop({ last_assistant_message: 'With tax?' }), null); k.stop({ session_id: 's2' })
  k.say('yes'); k.bash('node -e 1'); assert.equal(k.stop({ last_assistant_message: 'Done.' })?.decision, 'block')
})
test('a changed deployment script in a package needs a plan; packages and a test command do not', c, () => {
  const k = real(), pkg = x => JSON.stringify({ name: 'a', scripts: { test: 'node --test' }, ...x }); k.write('package.json', pkg()); k.sh('git add . && git commit -qm p'); k.say('x')
  assert.equal(k.edit('package.json', pkg({ dependencies: { a: '1' }, scripts: { test: 'vitest' } })).post, ''); assert.match(k.edit('package.json', pkg({ scripts: { deploy: 'sh go.sh' } })).post, /package\.json is a sensitive file/)
  for (const [was, now, asks] of [[{ scripts: { start: 'a' } }, { scripts: { start: 'b' } }, 1], [{}, { publishConfig: { registry: 'x' } }, 1], [{}, { version: '2', description: 'd', scripts: { test: 'b', 'lint:css': 'c', dev: 'd' } }, 0], [null, { scripts: { postinstall: 'a' } }, 1], [null, { scripts: { deploy: 'a' } }, 1], [null, { scripts: { start: 'a', build: 'b' }, dependencies: { a: '1' } }, 0], [null, { scripts: { preview: 'vite preview' } }, 0], [null, { scripts: { build: 'a', prebuild: 'b' } }, 1], [{}, { scripts: { 'dev:deploy': 'a' } }, 1], [{ scripts: {} }, { scripts: { preview: 'vite preview' } }, 0]]) {
    const q = real(); if (was) { q.write('package.json', pkg(was)); q.sh('git add . && git commit -qm p') } q.say('x'); assert.equal(/sensitive file/.test(q.edit('package.json', pkg(now)).post), !!asks, JSON.stringify([was, now]))
  }
})
test('a big change without a plan is said also when the push had it read, and when Codex stays away', c, () => {
  const k = kit(); online(k); k.say('x'); k.edit('n.js', big()); k.bash('git add . && git commit -qm n'); assert.match(k.bash('git push -q origin main').post, /now approved/); assert.equal(k.bash('git push -q origin main').code, 0); assert.match(k.stop()?.systemMessage || '', /without a written plan/); assert.equal(k.stop(), null)
  const q = kit(); q.say('x'); flag(q, 'down'); q.plan(q.edit('n.js', big()).post); assert.match(q.stop().systemMessage, /unavailable[\s\S]*plan could not be checked/)
})
test('a command that keeps running can not publish around the reading', c, () => {
  const k = kit({ auto: true }); online(k); k.say('x'); k.edit('app.js', 'BUG\n'); k.bash('git commit -qam b'); k.write('go.sh', 'git push -q origin main\n')
  const start = (tool_name, command, more = {}) => k.hook('PreToolUse', { tool_name, tool_use_id: `m${tool_name}`, tool_input: { command, ...more } }), later = () => k.agent('sh go.sh')
  assert.match(k.reason(start('Monitor', 'git push -q origin main')), /foreground/); k.stop({ background_tasks: [{ type: 'shell', status: 'running' }] })
  start('Monitor', 'sh go.sh'); assert.notEqual(later().code, 0)
  const q = { run_in_background: true }; k.stop({ last_assistant_message: 'ok?' }); start('Bash', 'sh go.sh', q); k.hook('PostToolUse', { tool_name: 'Bash', tool_use_id: 'mBash', tool_input: { command: 'sh go.sh', ...q }, tool_response: { backgroundTaskId: 'b' } }); assert.notEqual(later().code, 0)
})
test('a chat that worked before and now only answers leaves the unfinished work of another one alone', c, () => {
  const k = kit(), s2 = { session_id: 's2' }; k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.hook('UserPromptSubmit', { ...s2, prompt: 'build' }); k.bash('echo BUG > b.js', { id: 's2' }); const n = k.calls().length
  for (const command of ['', 'node -e 1']) { k.say('how does it work?'); if (command) k.bash(command); assert.equal(k.stop(), null); assert.equal(k.calls().length, n) } assert.equal(k.stop(s2).decision, 'block')
})
test('what the user edits stays theirs also when the answer ends with a question', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.bash('git commit -qam a'); k.stop(); k.write('auth.js', 'MINE\n'); k.say('how?'); assert.equal(k.stop({ last_assistant_message: 'Like this. More?' }), null); k.say('no'); assert.equal(k.stop(), null)
  k.say('go on'); k.edit('app.js', 'let a = 3\n'); k.stop(); assert.match(asked(k), /\+let a = 3/); assert.ok(!(asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')).includes('MINE'))
})
test('a missing plan is said once, also after the user accepted open points', c, () => {
  const k = real(); k.say('x'); k.edit('n.js', 'BUG\n' + big()); assert.equal(k.stop().decision, 'block'); k.edit('n.js', 'BUG 2\n' + big()); const m = k.stop().reason, a = m.match(/"(Accept [^"]*)"/)[1]
  k.hook('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [] }, tool_response: { answers: { 'What now?': a } } }); assert.match(k.stop()?.systemMessage || '', /without a written plan/); k.say('and?'); assert.equal(k.stop(), null)
})
