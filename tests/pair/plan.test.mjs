import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { kit, big } from './kit.mjs'
const c = { concurrency: true }
test('small edit passes without a plan', c, () => { const k = kit(); k.say('tweak'); assert.ok(!k.edit('app.js', 'let a = 2\n').denied); assert.deepEqual(k.calls(), []) })
test('large edit is refused until both plans are merged and agreed', c, () => {
  const k = kit(); k.say('build it'); const d = k.edit('new.js', big()).denied; assert.match(d, /needs a plan/); assert.ok(!d.includes('PARTNER PLAN'))
  assert.ok(k.edit('new.js', big()).denied)
  const p = k.planPath(d); assert.match(k.edit(p, 'mine').post, /PARTNER PLAN/); assert.ok(k.edit('new.js', big()).denied)
  assert.match(k.edit(p, 'merged').post, /Done when/); assert.match(k.edit(p, `## Done when\n${'1. a\n'.repeat(11)}`).post, /it has 11/); assert.equal(k.calls().length, 1); assert.match(k.edit(p, 'merged\n## Done when\n1. it opens\n').post, /Edits are open/); assert.ok(!k.edit('new.js', big()).denied); assert.deepEqual(k.calls(), ['codex draft', 'codex check'])
})
test('many small edits add up to a plan', c, () => { const k = kit(); k.say('x'); assert.ok(!k.edit('a.js', big(25)).denied); assert.match(k.edit('b.js', big(25)).denied, /changed lines/) })
test('a sensitive file always needs a plan', c, () => { const k = kit(); k.say('x'); assert.match(k.edit('db/migrations/1.sql', 'x').denied, /sensitive/) })
test('docs need nothing', c, () => { const k = kit(); k.say('x'); assert.ok(!k.edit('README.md', big(200)).denied); assert.equal(k.stop(), null); assert.deepEqual(k.calls(), []) })
test('design waits for the user to pick', c, () => {
  const k = kit(); fs.writeFileSync(`${k.t}/design`, ''); k.say('new page'); assert.match(k.plan(k.edit('p.tsx', big()).denied), /pair pick/)
  assert.ok(k.edit('p.tsx', big()).denied); const pick = k.say('pair pick 2'); assert.notEqual(pick.decision, 'block'); assert.match(pick.hookSpecificOutput.additionalContext, /look B/); assert.ok(!k.edit('p.tsx', big()).denied)
})
test('terminal cannot write project files before a plan', { ...c, skip: process.platform !== 'darwin' }, () => {
  const k = kit(); k.say('x'); assert.equal(k.bash('cat app.js && git status -s').code, 0)
  k.bash('echo BUG >> app.js'); const r = k.bash('echo BUG >> app.js'); assert.notEqual(r.code, 0); assert.match(r.post, /needs a plan/); assert.equal(fs.readFileSync(`${k.repo}/app.js`, 'utf8'), 'let a = 1\n')
  k.plan(r.post); assert.equal(k.bash('echo "let b" >> app.js').code, 0)
})
test('a small file blocked in the terminal is written with the edit tool, without a plan', { ...c, skip: process.platform !== 'darwin' }, () => {
  const k = kit(); k.say('x'); const r = k.bash('echo "let v" > v.js'); assert.notEqual(r.code, 0); assert.match(r.post, /needs no plan/); assert.ok(!k.edit('v.js', 'let v\n').denied); assert.deepEqual(k.calls(), []); assert.match(k.stop().systemMessage, /APPROVED/)
  k.say('y'); k.bash('echo 1 > w.js'); assert.match(k.bash('echo 1 > w.js').post, /needs a plan/)
})
test('a command about two projects reads both and writes neither', { ...c, skip: process.platform !== 'darwin' }, () => {
  for (const at of ['../b', 'build/b']) { // next to this one, and inside its build folder
    const k = kit(), b = path.resolve(k.repo, at); k.sh(`git clone -q . ${b}`); k.pair('enroll', b); k.say('x'); const r = k.bash(`cat app.js ${b}/app.js`); assert.equal(r.code, 0); assert.equal(r.post, '')
    assert.equal(k.bash(`mkdir -p build/x node_modules ${b}/node_modules && cat app.js ${b}/app.js`).code, 0)
    for (const f of [`${k.repo}/app.js`, `${b}/app.js`]) { assert.notEqual(k.bash(`cat app.js ${b}/app.js && echo BUG >> ${f}`).code, 0); assert.equal(fs.readFileSync(f, 'utf8'), 'let a = 1\n') }
  }
})
test('a new file in folders that do not exist yet is protected in the other project too', { ...c, skip: process.platform !== 'darwin' }, () => {
  for (const at of ['../b', 'build/b']) { const k = kit(), b = path.resolve(k.repo, at); k.sh(`git clone -q . ${b}`); k.pair('enroll', b); k.say('x'); assert.notEqual(k.bash(`cat app.js ${at}/app.js && mkdir -p ${at}/docs/guides && echo hello > ${at}/docs/guides/intro.md`).code, 0); assert.ok(!fs.existsSync(`${b}/docs`)) }
})
test('a pattern that stands for another project protects it', { ...c, skip: process.platform !== 'darwin' }, () => {
  const k = kit(), b = `${k.t}/lib-b`; k.sh(`git clone -q . ${b}`); k.pair('enroll', b); k.say('x'); assert.notEqual(k.bash('echo hello >> ../lib-*/app.js').code, 0); assert.equal(fs.readFileSync(`${b}/app.js`, 'utf8'), 'let a = 1\n')
})
test('a program that cannot start its own sandbox is not a blocked write', { ...c, skip: process.platform !== 'darwin' }, () => { const k = kit(); k.say('x'); for (let i = 0; i < 2; i++) assert.equal(k.bash('cat app.js; /usr/bin/sandbox-exec -p "(version 1)(allow default)(deny network*)" /usr/bin/true').post, ''); assert.deepEqual(k.calls(), []) })
test('quotes survive the sandbox wrapper; build folders stay writable', { ...c, skip: process.platform !== 'darwin' }, () => { const k = kit(); k.say('x'); assert.equal(k.bash(`printf '%s' "it's \\"ok\\" $((1+1))"`).out, `it's "ok" 2`); assert.equal(k.bash('mkdir -p node_modules/x && touch node_modules/x/y').code, 0) })
test('partner down keeps edits locked', c, () => { const k = kit(); fs.writeFileSync(`${k.t}/down`, ''); k.say('x'); assert.match(k.edit('n.js', big()).denied, /unavailable/); assert.ok(k.edit('n.js', big()).denied) })
test('Codex apply_patch goes through the same gate', c, () => { const k = kit(); k.say('x'); const command = `*** Begin Patch\n*** Add File: n.js\n${big().replace(/^/gm, '+')}\n*** End Patch`; assert.match(k.reason(k.pre('apply_patch', { command }, 'codex')), /needs a plan/); assert.deepEqual(k.calls(), ['claude draft']) })
test('writing and committing in one command is still locked', { ...c, skip: process.platform !== 'darwin' }, () => { const k = kit(); k.say('x'); const r = k.bash(`cat > n.js <<'X'\n${big()}X\ngit add -A && git commit -qm sneak`); assert.notEqual(r.code, 0); assert.match(r.post, /Nothing was written/); assert.ok(!fs.existsSync(`${k.repo}/n.js`)) })
test('replacing a long file with one line counts what is removed', c, () => { const k = kit(); k.write('long.js', big()); k.sh('git add . && git commit -qm l'); k.say('x'); assert.match(k.edit('long.js', 'x\n').denied, /changed lines/) })
test('one patch over many files counts them all', c, () => { const k = kit(); k.say('x'); const command = ['a', 'b', 'c', 'd'].map(f => `*** Add File: ${f}.js\n+x`).join('\n'); assert.match(k.reason(k.pre('apply_patch', { command }, 'codex')), /4 files/) })
test('messages from before the repo was touched are not sent', c, () => { const k = kit(); for (const prompt of ['SECRET CHAT', 'fix the repo']) k.hook('UserPromptSubmit', { cwd: '/tmp', prompt }); k.edit('n.js', big()); const p = fs.readFileSync(`${k.t}/last-prompt`, 'utf8'); assert.ok(!p.includes('SECRET CHAT')); assert.ok(p.includes('fix the repo')) })
test('deleting a long file by patch needs a plan', c, () => { const k = kit(); k.write('long.js', big()); k.sh('git add . && git commit -qm l'); k.say('x'); assert.match(k.reason(k.pre('apply_patch', { command: '*** Begin Patch\n*** Delete File: long.js\n*** End Patch' }, 'codex')), /changed lines/) })
test('reordering a long file counts as a large change', c, () => { const k = kit(); k.write('long.js', big()); k.sh('git add . && git commit -qm l'); k.say('x'); assert.match(k.edit('long.js', big().trim().split('\n').reverse().join('\n') + '\n').denied, /changed lines/) })
test('planning works in an empty repo', c, () => { const k = kit(); k.sh('git rm -rq . && git commit -qm empty'); k.say('x'); assert.match(k.edit('n.js', big()).denied, /needs a plan/) })
test('points still open after the last exchange join the plan and nobody has to wait', c, () => {
  const k = kit(); k.say('x'); const p = k.planPath(k.edit('n.js', big()).denied); k.edit(p, 'mine'); const plan = n => `BADPLAN ${n}\n## Done when\n1. it opens\n`; for (const n of [1, 2]) { assert.match(k.edit(p, plan(n)).post, /Not agreed yet/); assert.ok(k.edit('n.js', big()).denied) }
  assert.match(k.edit(p, plan(3)).post, /now part of the plan[\s\S]*fix the plan/); assert.ok(!k.edit('n.js', big()).denied); k.stop(); assert.match(fs.readFileSync(`${k.t}/last-prompt`, 'utf8'), /ALSO REQUIRED[^\n]*\n- fix the plan/)
})

test('a finished plan closes at the next message; an unfinished one stays', c, () => {
  const k = kit(); k.say('x'); k.plan(k.edit('n.js', big()).denied); k.edit('n.js', 'BUG\n' + big()); assert.equal(k.stop().decision, 'block'); k.say('go on'); assert.ok(!k.edit('n.js', big()).denied)
  assert.match(k.stop().systemMessage, /APPROVED/); k.say('another thing'); assert.ok(!k.edit('app.js', 'let a = 5\n').denied); assert.match(k.edit('z.js', big()).denied, /needs a plan/)
})
test('instructions that agents run are code, other documents are not', c, () => { const k = kit(); k.say('x'); assert.match(k.edit('skills/a/SKILL.md', big()).denied, /needs a plan/); const q = kit(); q.say('x'); assert.ok(!q.edit('docs/soft-skills/a.md', big()).denied) })
test('naming a branch never approves a spec', c, () => { const k = kit(); k.say('x'); k.edit('docs/ultrapowers/specs/2026-01-01-x-design.md', '# S\n'); assert.match(k.say('pair accept main').reason, /No branch/); assert.ok(k.edit('n.js', big()).denied) })
test('a plan can start for a project below the folder where Claude was opened', { ...c, skip: process.platform !== 'darwin' }, () => {
  const k = kit(), at = { cwd: k.t, tool_name: 'Bash' }; k.hook('UserPromptSubmit', { cwd: k.t, prompt: 'x' })
  const bash = c => { const command = k.hook('PreToolUse', { ...at, tool_input: { command: c } }).hookSpecificOutput.updatedInput.command, x = k.agent(command, k.t); assert.notEqual(x.code, 0); return k.hook('PostToolUseFailure', { ...at, tool_input: { command }, tool_response: x.out })?.hookSpecificOutput?.additionalContext || '' }
  const cmd = `cd repo && printf '%s' "it's" > v.js`; assert.match(bash(cmd), /Nothing was written/); assert.match(bash(cmd), /needs a plan/)
})
