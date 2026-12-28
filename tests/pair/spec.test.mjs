import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { big, kit, STORIES } from './kit.mjs'
const c = { concurrency: true }, S = 'docs/ultrapowers/specs/2026-01-01-x-design.md'
const code = m => m.match(/Approve ([0-9a-f]{6})/)[1], asked = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8')
const menu = (k, a, q = 'Is the spec right?') => k.hook('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [] }, tool_response: { answers: { [q]: a } } })
const ctx = r => r?.hookSpecificOutput?.additionalContext || ''
const checked = k => { k.say('build x'); return k.edit(S, '# Spec\n').post }
test('a checked spec, approved in a menu, is the only plan', c, () => {
  const k = kit(), m = checked(k); assert.match(m, /agrees/); assert.match(k.edit('n.js', big()).denied, /waits for the user/)
  assert.equal(menu(k, 'I want to change something'), null); assert.ok(k.edit('n.js', big()).denied)
  assert.match(ctx(menu(k, `Approve ${code(m)}`)), /Pair reviews this build/); assert.ok(!k.edit('n.js', big()).denied); assert.deepEqual(k.calls(), ['codex spec'])
  assert.match(k.stop().systemMessage, /APPROVED/); assert.match(asked(k), /PLAN\n# Spec/)
})
test('answers given in menus reach the reviewer', c, () => { const k = kit(); k.say('x'); menu(k, 'Only euros', 'Which currency?'); k.edit(S, '# Spec\n'); assert.match(asked(k), /Which currency\?\nAnswered: Only euros/) })
test('answers given while pair is off stay private', c, () => { const k = kit(); k.say('pair off'); k.say('a'); menu(k, 'PRIVATE'); k.say('pair on'); k.say('b'); k.edit(S, '# Spec\n'); assert.ok(!asked(k).includes('PRIVATE')) })
test('a plain ok counts only right after the question for this revision', c, () => {
  const k = kit(), a = code(checked(k)); k.hook('Stop', { last_assistant_message: `The spec is ready.\n\nApprove ${a}?` }); assert.match(ctx(k.say('Vale.')), /approved the spec/); assert.ok(!k.edit('n.js', big()).denied)
  const q = kit(), b = code(checked(q)); q.hook('Stop', { last_assistant_message: 'Do you also want euros?' }); q.say('vale'); assert.ok(q.edit('n.js', big()).denied)
  q.hook('Stop', { last_assistant_message: `Approve ${b}?` }); q.say('what does it cost?'); q.say('ok'); assert.ok(q.edit('n.js', big()).denied); assert.notEqual(q.say('pair accept').decision, 'block'); assert.ok(!q.edit('n.js', big()).denied)
})
test('only the exact menu choice approves, and only the checked text', c, () => {
  const k = kit(), a = code(checked(k)); assert.equal(menu(k, `Do not Approve ${a}`), null); assert.ok(k.edit('n.js', big()).denied); k.write(S, '# Swapped\n'); assert.match(ctx(menu(k, `Approve ${a}`)), /does not count/); assert.ok(k.edit('n.js', big()).denied)
  const q = kit(), b = code(checked(q)); menu(q, `Approve ${b} (Recommended)`); assert.ok(!q.edit('n.js', big()).denied)
})
test('an approved spec survives a pause without code', c, () => { const k = kit(), a = code(checked(k)); k.stop(); k.say('wait'); k.stop(); k.say('hm'); k.stop(); menu(k, `Approve ${a}`); k.stop(); k.say('go'); k.stop(); k.say('now'); assert.ok(!k.edit('n.js', big()).denied) })
test('an old code does not approve a changed spec', c, () => { const k = kit(), a = code(checked(k)), b = code(k.edit(S, '# Spec two\n').post); assert.notEqual(a, b); menu(k, `Approve ${a}`); assert.ok(k.edit('n.js', big()).denied); menu(k, `Approve ${b}`); assert.ok(!k.edit('n.js', big()).denied) })
test('points on the spec come before the user, three rounds at most', c, () => {
  const k = kit(); k.say('x'); for (const n of [1, 2]) { const m = k.edit(S, `BADPLAN ${n}\n`).post; assert.match(m, /has points/); assert.ok(!/Approve/.test(m)) }
  assert.match(asked(k), /YOUR POINTS\n- fix the plan/); assert.match(k.edit(S, 'BADPLAN 3\n').post, /still open[\s\S]*Approve/)
})
test('a spec changed behind the tools locks editing again', c, () => { const k = kit(), m = checked(k); menu(k, `Approve ${code(m)}`); k.write(S, '# Other\n'); assert.match(k.edit('n.js', big()).denied, /not checked in its current form/); assert.match(k.edit(S, '# Other\n').post, /Approve/) })
test('the spec stays open over tickets and messages, and closes when built', c, () => {
  const k = kit(), m = checked(k); menu(k, `Approve ${code(m)}`); fs.writeFileSync(`${k.t}/incomplete`, ''); k.edit('n.js', big()); k.bash('git add n.js && git commit -qm one'); assert.equal(k.stop().decision, 'block'); k.say('how is it going?'); assert.ok(!k.edit('m.js', big()).denied)
  fs.rmSync(`${k.t}/incomplete`); assert.match(k.stop().systemMessage, /APPROVED/); k.say('new thing'); assert.match(k.edit('z.js', big()).denied, /needs a plan/)
})
test('small edits to an older spec start nothing', c, () => { const k = kit(); k.write(S, '# Old\n'); k.sh('git add . && git commit -qm s'); k.say('x'); assert.equal(k.hook('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: `${k.repo}/${S}`, old_string: 'a', new_string: 'b' } }), null); assert.deepEqual(k.calls(), []) })
test('reviewer down: the spec is not approved by itself', c, () => { const k = kit(); fs.writeFileSync(`${k.t}/down`, ''); k.say('x'); assert.match(k.edit(S, '# S\n').post, /unavailable/); assert.ok(k.edit('n.js', big()).denied) })
test('a small change next to a waiting spec does not use the spec up', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); fs.writeFileSync(`${k.t}/incomplete`, ''); const a = code(k.edit(S, '# Spec\n').post); assert.match(k.hook('Stop', { last_assistant_message: `Approve ${a}?` }).systemMessage, /APPROVED/); assert.match(ctx(k.say('ok')), /approved the spec/); assert.ok(!k.edit('n.js', big()).denied) })
test('a yes in another session approves nothing', c, () => { const k = kit(), a = code(checked(k)); k.hook('Stop', { last_assistant_message: `Approve ${a}?` }); assert.equal(k.hook('UserPromptSubmit', { session_id: 's2', prompt: 'ok' }), null); assert.ok(k.edit('n.js', big()).denied); assert.match(ctx(k.say('ok')), /approved/) })
test('code built under a changed spec is checked against the new text', c, () => { const k = kit(), a = code(checked(k)); menu(k, `Approve ${a}`); k.edit('n.js', 'BUG\n' + big()); k.stop(); const b = code(k.edit(S, '# Spec with more\n').post); menu(k, `Approve ${b}`); k.edit('n.js', big()); assert.match(k.stop().systemMessage, /APPROVED/); assert.deepEqual(k.calls().filter(x => /re(view|check)/.test(x)), ['codex review', 'codex recheck']); const p = fs.readFileSync(`${k.t}/last-prompt`, 'utf8'); assert.match(p, /new instructions[\s\S]*# Spec with more/) })
test('single edits to the active spec wait for one full write; checks stop after three', c, () => {
  const k = kit(), a = code(checked(k)); menu(k, `Approve ${a}`); k.write(S, '# Spec b\n'); assert.match(ctx(k.hook('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: `${k.repo}/${S}`, old_string: 'a', new_string: 'b' } })), /write the whole file once/); assert.equal(k.calls().length, 1); assert.ok(k.edit('n.js', big()).denied)
  const q = kit(); q.say('x'); for (const n of [1, 2, 3]) q.edit(S, `BADPLAN ${n}\n`); const m = q.edit(S, 'BADPLAN 4\n').post; assert.match(m, /cannot be approved yet/); assert.ok(!/Approve/.test(m)); assert.equal(q.calls().length, 3); assert.equal(q.say('pair accept').decision, 'block'); q.say('ok'); assert.ok(q.edit('n.js', big()).denied); assert.match(q.edit(S, '# Four\n').post, /Approve/)
})
test('the terminal locks too when the spec changed', { ...c, skip: process.platform !== 'darwin' }, () => { const k = kit(), a = code(checked(k)); menu(k, `Approve ${a}`); k.write(S, '# Other\n'); assert.notEqual(k.bash('echo x > gen.js').code, 0) })
test('a build waits while its spec is being changed', c, () => {
  const k = kit(); k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main'); const a = code(checked(k)); menu(k, `Approve ${a}`); k.edit('n.js', 'BUG\n' + big()); k.bash('git add n.js && git commit -qm n'); const b = code(k.edit(S, '# Spec b\n').post)
  assert.equal(k.stop(), null); assert.match(k.bash('git push -q origin main').post, /being changed/); assert.equal(k.calls().filter(x => /review/.test(x)).length, 0); menu(k, `Approve ${b}`); assert.equal(k.stop().decision, 'block'); assert.match(asked(k), /PLAN\n# Spec b/)
})
test('after an outage the recheck still compares with the version that was read', c, () => { const k = kit(); k.say('x'); k.edit(S, 'BADPLAN A\n'); fs.writeFileSync(`${k.t}/down`, ''); k.edit(S, 'version B\n'); fs.rmSync(`${k.t}/down`); k.edit(S, 'version B\n'); assert.match(asked(k), /THE VERSION YOU CHECKED\nBADPLAN A/) })
test('approved work does not go out while its spec is being changed', c, () => { const k = kit(); k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main'); const a = code(checked(k)); menu(k, `Approve ${a}`); k.edit('n.js', big()); k.bash('git add n.js && git commit -qm n'); assert.match(k.stop().systemMessage, /APPROVED/); k.edit(S, '# Spec b\n'); assert.match(k.bash('git push -q origin main').post, /being changed/) })
const origin = 'git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main'
test('a spec changed last thing in the turn is not approved against the old text', c, () => { const k = kit(); k.sh(origin); const a = code(checked(k)); menu(k, `Approve ${a}`); k.edit('n.js', big()); k.bash('git add n.js && git commit -qm n'); k.write(S, '# Late\n'); assert.equal(k.stop(), null); assert.equal(k.calls().length, 1); assert.notEqual(k.agent('git push -q origin main').code, 0); assert.match(k.edit('m.js', big()).denied, /not checked/) })
test('an approved spec stays open through many quiet turns', c, () => { const k = kit(), a = code(checked(k)); menu(k, `Approve ${a}`); for (let i = 0; i < 7; i++) { k.stop(); k.say('hm') } assert.ok(!k.edit('n.js', big()).denied) })
test('a question from the user does not drop a changed spec that waits for approval', c, () => {
  const k = kit(); k.sh(origin); const a = code(checked(k)); menu(k, `Approve ${a}`); k.edit('n.js', big()); k.bash('git add n.js && git commit -qm n'); assert.match(k.stop().systemMessage, /APPROVED/)
  const b = code(k.edit(S, '# Spec b\n').post); k.say('how long will it take?'); assert.match(k.bash('git push -q origin main').post, /being changed/); menu(k, `Approve ${b}`); k.say('go'); assert.ok(!k.edit('m.js', big()).denied)
})
test('a spec written from a new session in the folder above is checked without the user\'s own files', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam x'); k.write('user.js', 'PRIVATE\n'); k.write('notes.md', 'PRIVATE\n')
  const s = { session_id: 's2', cwd: k.t }, i = { ...s, tool_name: 'Write', tool_input: { file_path: `${k.repo}/${S}`, content: '# Spec\n' + STORIES } }; k.hook('UserPromptSubmit', { ...s, prompt: 'y' }); k.hook('PreToolUse', i); k.write(S, '# Spec\n' + STORIES); assert.match(ctx(k.hook('PostToolUse', i)), /Approve/); assert.ok(!(asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')).includes('PRIVATE'))
})
test('a spec the user changed in an editor after the build waits for its approval; one that is gone does not', c, () => {
  for (const gone of [false, true]) { const k = kit(); k.sh(origin); const a = code(checked(k)); menu(k, `Approve ${a}`); k.edit('n.js', big()); k.bash('git add n.js && git commit -qm n'); assert.match(k.stop().systemMessage, /APPROVED/); if (gone) fs.rmSync(`${k.repo}/${S}`); else k.write(S, '# Mine\n'); k.say('and now?'); const r = k.bash('git push -q origin main'); if (gone) assert.equal(r.code, 0, r.out); else assert.match(r.post, /being changed/) }
})
