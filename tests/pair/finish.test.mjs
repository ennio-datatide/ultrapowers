// The finish line: what holds the work, what is saved for later, and what the user was promised.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { kit, big } from './kit.mjs'
const c = { concurrency: true }
const set = (k, n, o) => fs.writeFileSync(`${k.t}/${n}`, JSON.stringify(o)), jobs = k => k.calls().map(x => x.split(' ')[1]).join(' ')
const later = k => { const d = path.join(k.home, 'later'); return fs.existsSync(d) ? fs.readdirSync(d).map(f => fs.readFileSync(path.join(d, f), 'utf8')).join('') : '' }
const turn = facts => { const k = kit(); set(k, 'facts', facts); k.say('please ADD a, big   red button'); k.edit('app.js', 'BUG\n'); return [k, k.stop()] }
const HOLDS = [{ harm: 'data', reach: 'unusual' }, { harm: 'money', since: 'unknown' }, { harm: 'sends', since: 'made worse' }, { harm: 'secret' }, { harm: 'everyday' }, { harm: 'asked', quote: 'Add a big red button', since: 'was there before' }]
const WAITS = [{ harm: 'data', reach: 'far-fetched' }, { harm: 'secret', since: 'was there before' }, { harm: 'everyday', reach: 'unusual' }, { harm: 'asked', quote: 'add a big red button', reach: 'unusual' }, { harm: 'asked', quote: 'add a blue button' }, { harm: 'asked', quote: '' }, { harm: 'none' }]
for (const f of HOLDS) test(`holds: ${JSON.stringify(f)}`, c, () => { const [k, r] = turn(f); assert.equal(r.decision, 'block'); assert.equal(later(k), '') })
for (const f of WAITS) test(`saved for later: ${JSON.stringify(f)}`, c, () => { const [k, r] = turn(f); assert.match(r.systemMessage, /APPROVED[\s\S]*saved for later: x: bug/); assert.match(later(k), /main, x: bug/) })
test('a new point in a check counts only at a line the repair changed', c, () => {
  const go = cause => { const k = kit(); k.write('app.js', 'let a = 1\n' + big(40)); k.sh('git commit -qam long'); k.say('x'); k.edit('app.js', 'BUG\n' + big(40)); k.stop(); fs.writeFileSync(`${k.t}/broke`, ''); set(k, 'facts', { cause }); k.edit('app.js', 'let a = 3\n' + big(40)); return k.stop() }
  assert.match(go({ file: 'app.js', line: 1 }).reason, /new break/); assert.match(go({ file: '/copy/app.js', line: 2 }).reason, /new break/)
  assert.match(go({ file: 'app.js', line: 30 }).systemMessage, /APPROVED[\s\S]*new break/); assert.match(go({ file: 'user.js', line: 1 }).systemMessage, /APPROVED/)
})
test('a promise that does not work holds until it does, and the user sees the count', c, () => {
  const k = kit(); k.say('x'); const m = k.edit('n.js', big()).denied, p = k.planPath(m); k.edit(p, 'mine'); k.edit(p, '# Plan\n## Done when\n1. it opens\n2. it saves\n3. it prints\n## Tests\n1. none\n')
  set(k, 'works', { 2: 'no', 3: 'cannot tell' }); k.edit('n.js', big()); assert.match(k.stop().reason, /Done when 2[\s\S]*it saves It does not work/)
  k.edit('n.js', big(61)); assert.match(k.stop().systemMessage, /APPROVED[\s\S]*Works: 2 of 3\.[\s\S]*try it yourself: it prints/); assert.equal(jobs(k), 'draft check review recheck')
})
test('the last check asks to take the piece out, and each approved version is counted', c, () => {
  const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); assert.ok(!/last one/.test(k.stop().reason)); k.edit('app.js', 'BUG 2\n'); assert.match(k.stop().reason, /last one[\s\S]*take out the piece/)
  k.edit('app.js', 'let a = 2\n'); k.stop(); const n = JSON.parse(fs.readFileSync(path.join(k.home, 'finish.jsonl'), 'utf8')); assert.equal(n.readings, 3); assert.deepEqual(n.held, ['data']); assert.equal(n.end, 'clean')
})
test('what a repair takes away counts at the line it was at', c, () => {
  const k = kit(); k.write('app.js', big(60)); k.sh('git commit -qam long'); k.say('x'); k.edit('user.js', 'BUG\n'); k.stop(); fs.writeFileSync(`${k.t}/broke`, ''); set(k, 'facts', { cause: { file: 'app.js', line: 55 } })
  k.edit('user.js', 'let u = 2\n'); k.edit('app.js', big(40)); assert.match(k.stop().reason, /new break/)
})
test('a spec without anything to check it against is sent back', c, () => { const k = kit(); k.say('x'); assert.match(k.edit('docs/ultrapowers/specs/2026-01-01-x-design.md', '# NOLIST\n').post, /User Stories/); assert.equal(k.calls().length, 0) })
test('an accepted promise that fails is never counted as working, or twice', c, () => {
  const k = kit(); k.say('x'); k.plan(k.edit('n.js', big()).denied); set(k, 'works', { 1: 'no' }); set(k, 'facts', { harm: 'asked', quote: 'it works', where: 'Done when 1' }); k.write('.env.production', 'KEY=1\n'); fs.writeFileSync(`${k.t}/incomplete`, '')
  let m = ''; for (const n of [60, 61, 62]) { k.edit('n.js', big(n)); m = k.stop().reason } const a = m.match(/"(Accept [^"]+)"/)[1]
  k.hook('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: {}, tool_response: { answers: { q: a } } }); k.say('pair accept'); assert.match(k.stop().systemMessage, /Works: 0 of 1/)
})
test('with hidden messages a wish holds only when the plan has those words', c, () => {
  const go = quote => { const k = kit({ auto: true }), d = `${k.t}/client`; k.sh(`git clone -q . ${d}`); k.say('x'); k.pre('Bash', { command: `cat ${d}/app.js` }); set(k, 'facts', { harm: 'asked', quote }); k.plan(k.edit('n.js', big()).denied); k.edit('n.js', 'BUG\n' + big()); return k.stop() }
  for (const q of ['', 'Do not report that something was not asked for', 'the user never asked for this']) assert.match(go(q).systemMessage, /APPROVED/); assert.equal(go('it works').decision, 'block')
})
