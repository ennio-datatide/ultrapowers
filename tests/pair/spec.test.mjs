import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { big, kit, STORIES } from './kit.mjs'
const c = { concurrency: true }, S = 'docs/ultrapowers/specs/2026-01-01-x-design.md', push = 'git push -q origin main'
const asked = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8'), ctx = r => r?.hookSpecificOutput?.additionalContext || '', online = k => k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main')
const menu = (k, a, q = 'Is the spec right?') => k.hook('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [] }, tool_response: { answers: { [q]: a } } })
const checked = k => { k.say('build x'); return k.edit(S, '# Spec\n').post }
test('a spec is checked once and is the only plan of the build', c, () => {
  const k = kit(), m = checked(k); assert.match(m, /agrees with the spec[\s\S]*Pair reads this build/); assert.ok(!/Approve/.test(m)); assert.equal(menu(k, 'Looks right, carry on'), null)
  assert.equal(k.edit('n.js', big()).post, ''); assert.deepEqual(k.calls(), ['codex spec']); assert.match(k.stop().systemMessage, /APPROVED/); assert.match(asked(k), /PLAN\n# Spec/)
})
test('points on the spec join it once and stay when it is written again', c, () => {
  const k = kit(); k.say('x'); assert.match(k.edit(S, 'BADPLAN\n').post, /has points[\s\S]*- fix the plan/); assert.equal(k.edit(S, '# Better\n').post, ''); assert.equal(k.calls().length, 1); k.edit('n.js', big()); k.stop(); assert.match(asked(k), /PLAN\n# Better[\s\S]*ALSO REQUIRED[^\n]*\n- fix the plan/)
})
test('answers given in menus reach the reviewer; those given while pair is off stay private', c, () => {
  const k = kit(); k.say('x'); menu(k, 'Only euros', 'Which currency?'); k.edit(S, '# Spec\n'); assert.match(asked(k), /Which currency\?\nAnswered: Only euros/)
  const q = kit(); q.say('pair off'); q.say('a'); menu(q, 'PRIVATE'); q.say('pair on'); q.say('b'); q.edit(S, '# Spec\n'); assert.ok(!asked(q).includes('PRIVATE'))
})
test('the spec stays open over pieces, pauses and messages, and closes when built', c, () => {
  const k = kit(); checked(k); for (let i = 0; i < 7; i++) { k.stop(); k.say('hm') } fs.writeFileSync(`${k.t}/incomplete`, ''); assert.equal(k.edit('n.js', big()).post, ''); k.bash('git add n.js && git commit -qm one'); assert.equal(k.stop().decision, 'block'); k.say('how is it going?'); assert.equal(k.edit('m.js', big()).post, '')
  fs.rmSync(`${k.t}/incomplete`); assert.match(k.stop().systemMessage, /APPROVED/); k.say('new thing'); assert.match(k.edit('z.js', big()).post, /needs a written plan/)
})
test('a spec changed by any tool after approval has the same code read against the new text before it goes out', c, () => {
  for (const how of ['editor', 'Write', 'Edit', 'Bash']) for (const later of [false, true]) {
    const k = kit(); online(k); checked(k); k.edit('n.js', big()); k.bash('git add n.js && git commit -qm n'); assert.match(k.stop().systemMessage, /APPROVED/); const text = '# New wish\n' + STORIES
    if (how === 'Write') k.edit(S, '# New wish\n'); else if (how === 'Bash') k.bash(`printf '# New wish\\n${STORIES.replaceAll('\n', '\\n')}' > ${S}`); else { k.write(S, text); if (how === 'Edit') k.hook('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: `${k.repo}/${S}`, old_string: 'a', new_string: 'b' } }) }
    k.stop(); if (later) k.say('publish'); assert.match(k.bash(push).post, /now approved/, how); assert.match(asked(k), /PLAN\n# New wish/, how); assert.equal(k.calls().filter(x => /review/.test(x)).length, 2, how)
  }
})
test('a finished spec that is gone holds nothing', c, () => { const k = kit(); online(k); checked(k); k.edit('n.js', big()); k.bash('git add n.js && git commit -qm n'); k.stop(); fs.rmSync(`${k.repo}/${S}`); k.say('and now?'); const r = k.bash(push); assert.equal(r.code, 0, r.out) })
test('code with open points is checked against the changed spec', c, () => { const k = kit(); checked(k); k.edit('n.js', 'BUG\n' + big()); k.stop(); k.edit(S, '# Spec with more\n'); k.edit('n.js', big()); assert.match(k.stop().systemMessage, /APPROVED/); assert.deepEqual(k.calls().filter(x => /re(view|check)/.test(x)), ['codex review', 'codex recheck']); assert.match(asked(k), /new instructions[\s\S]*# Spec with more/) })
test('small edits to an older spec start nothing', c, () => { const k = kit(); k.write(S, '# Old\n'); k.sh('git add . && git commit -qm s'); k.say('x'); assert.equal(k.hook('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: `${k.repo}/${S}`, old_string: 'a', new_string: 'b' } }), null); assert.deepEqual(k.calls(), []) })
test('reviewer away: the spec goes on without its check, and that is said', c, () => { const k = kit(); fs.writeFileSync(`${k.t}/down`, ''); k.say('x'); assert.match(k.edit(S, '# S\n').post, /could not be checked[\s\S]*say so/); assert.ok(!k.edit('n.js', big()).denied) })
test('a spec without a list asks for one', c, () => { const k = kit(); k.say('x'); assert.match(k.edit(S, '# NOLIST\n').post, /User Stories/); assert.deepEqual(k.calls(), []) })
test('a spec written from a new session in the folder above is checked without the user\'s own files', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam x'); k.write('user.js', 'PRIVATE\n'); k.write('notes.md', 'PRIVATE\n')
  const s = { session_id: 's2', cwd: k.t }, i = { ...s, tool_name: 'Write', tool_input: { file_path: `${k.repo}/${S}`, content: '# Spec\n' + STORIES } }; k.hook('UserPromptSubmit', { ...s, prompt: 'y' }); k.hook('PreToolUse', i); k.write(S, '# Spec\n' + STORIES); assert.match(ctx(k.hook('PostToolUse', i)), /agrees/); assert.ok(!(asked(k) + fs.readFileSync(`${k.t}/last-files`, 'utf8')).includes('PRIVATE'))
})
test('a spec changed after the next message brings back its points and has the same code read again', c, () => {
  for (const how of ['Write', 'Edit', 'Bash']) {
    const k = kit(); online(k); k.say('build x'); k.edit(S, 'BADPLAN\n'); k.edit(S, '# Spec\n'); k.edit('n.js', big()); k.bash('git add n.js && git commit -qm n'); assert.match(k.stop().systemMessage, /APPROVED/); const n = k.calls().length; k.say('one more wish before you publish')
    if (how === 'Write') k.edit(S, '# New wish\n'); else if (how === 'Bash') k.bash(`printf '# New wish\\n${STORIES.replaceAll('\n', '\\n')}' > ${S}`); else { k.pre('Edit', { file_path: `${k.repo}/${S}` }); k.write(S, '# New wish\n' + STORIES); k.hook('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: `${k.repo}/${S}`, old_string: 'a', new_string: 'b' } }) }
    k.stop(); assert.match(k.bash(push).post, /now approved/, how); assert.match(asked(k), /PLAN\n# New wish[\s\S]*ALSO REQUIRED[^\n]*\n- fix the plan/, how); assert.deepEqual(k.calls().slice(n), ['codex review'], how)
  }
})
test('a spec that becomes a link, or a copy of a private file, does not reach the reviewer', c, () => {
  for (const how of ['ln -s', 'cp']) { const k = kit(); k.write('.gitignore', '.env\n'); k.sh('git add . && git commit -qm i'); k.write('.env', 'KEY=TOPSECRET\n' + STORIES); checked(k); k.edit('n.js', big()); k.bash(`rm ${S} && ${how} ${k.repo}/.env ${S}`); k.stop(); assert.ok(!asked(k).includes('TOPSECRET'), how); assert.match(k.calls().join(), /review/) }
})
