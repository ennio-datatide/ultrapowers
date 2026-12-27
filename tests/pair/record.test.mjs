// One reading is kept until its points are settled: a plan, a message or the end of a turn never starts it over.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { big, kit } from './kit.mjs'
const c = { concurrency: true }, push = 'git push -q origin main', out = `git add -A && git commit -qm w; ${push}`
const online = () => { const k = kit(); assert.equal(k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main').code, 0); return k }
const jobs = k => k.calls().map(x => x.split(' ')[1]).filter(x => /^re/.test(x)).join(' '), last = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8')
const bad = () => { const k = online(); k.sh('echo BUG > app.js && git commit -qam x'); k.say('publish'); assert.match(k.bash(push).post, /found problems/); return k }
const capped = () => { const k = bad(); for (const n of [2, 3]) { k.edit('app.js', `BUG ${n}\n`); k.bash(out) } assert.equal(jobs(k), 'review recheck recheck'); return k }

test('a release with a plan for the fixes, the limit and a new message is read whole once, then goes out', c, () => {
  const k = bad(); k.plan(k.edit('n.js', big()).denied); k.edit('n.js', big()); k.edit('app.js', 'BUG 2\n'); k.bash(out); k.edit('app.js', 'BUG 3\n'); k.bash(out); assert.match(k.stop().reason, /NOT APPROVED/)
  k.say('fix it and publish'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED for push/); assert.equal(jobs(k), 'review recheck recheck recheck'); k.sh('git add -A && git commit -qm f'); assert.equal(k.bash(push).code, 0); assert.equal(jobs(k), 'review recheck recheck recheck')
})
test('a plan for the fixes keeps the reading, and the check sees the plan', c, () => { const k = bad(); k.plan(k.edit('n.js', big()).denied); k.edit('n.js', big()); k.edit('app.js', 'let a = 2\n'); assert.match(k.bash(out).post, /now approved/); assert.equal(jobs(k), 'review recheck'); assert.match(last(k), /new instructions[\s\S]*PLAN\nmerged/) })
test('after the limit a question reads nothing and keeps the points; a fix is checked', c, () => {
  const k = capped(); k.stop(); for (const q of ['what happened?', 'and now?']) { k.say(q); assert.match(k.stop().systemMessage, /NOT APPROVED[\s\S]*pair accept/) } assert.equal(jobs(k), 'review recheck recheck')
  k.say('fix it'); for (const n of [4, 5]) { k.edit('app.js', `BUG ${n}\n`); assert.equal(k.stop().decision, 'block') } k.edit('app.js', 'BUG 6\n'); k.stop(); assert.equal(jobs(k), 'review recheck recheck recheck recheck')
})
test('after a question the open points can still be accepted', c, () => { const k = capped(); k.stop(); k.say('what happened?'); k.stop(); assert.notEqual(k.say('pair accept').decision, 'block'); assert.equal(k.agent(push).code, 0) })
test('new work asked for while points are open is checked as new work', c, () => {
  const k = bad(); k.say('NEWWISH also add a login'); k.edit('app.js', 'let a = 2\n'); k.edit('login.js', 'let l = 1\n'); k.stop(); assert.equal(jobs(k), 'review recheck'); assert.match(last(k), /new instructions/); assert.match(last(k), /NEWWISH/); assert.match(last(k).split('\nDIFF\n')[1], /login\.js/)
  const q = bad(); q.edit('app.js', 'let a = 2\n'); q.stop(); assert.ok(!/new instructions/.test(last(q)))
})
test('a changed plan is checked even when the code did not change', c, () => { const k = kit(); k.say('x'); k.plan(k.edit('n.js', big()).denied); k.edit('n.js', 'BUG\n' + big()); k.stop(); const f = `${k.home}/state/${fs.readdirSync(`${k.home}/state`)[0]}/state.json`, s = JSON.parse(fs.readFileSync(f)); s.planText = 'ANOTHER PLAN'; fs.writeFileSync(f, JSON.stringify(s)); k.stop(); assert.equal(jobs(k), 'review recheck'); assert.match(last(k), /ANOTHER PLAN/) })
test('approving one change does not let older unread work out', c, () => {
  const k = online(); k.sh('echo 1 > old.js && git add . && git commit -qm old'); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); k.say('go on'); k.edit('app.js', 'let a = 2\n'); const m = k.stop().systemMessage; assert.match(m, /APPROVED, this change only/); assert.ok(!/for push/.test(m))
  k.sh('git commit -qam y'); assert.match(k.bash(push).post, /now approved/); assert.match(last(k), /old\.js/); assert.equal(jobs(k), 'review recheck review')
})
test('a reading made for one destination does not count for one that has less', c, () => {
  const k = online(); k.sh('echo 1 > one.js && git add . && git commit -qm one && git push -q origin main; echo BUG > app.js && git commit -qam x'); k.say('publish'); k.bash(push); k.sh('git init -q --bare -b main ../new.git && git remote set-url origin ../new.git'); k.edit('app.js', 'let a = 2\n'); k.bash(out); assert.equal(jobs(k), 'review review')
})
test('points on code that went back to what is published are gone', c, () => { const k = online(); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); k.sh('git checkout app.js'); k.stop(); k.say('y'); assert.ok(!/open review/.test(k.say('pair status').reason)) })
test('points of a branch that was deleted are gone', c, () => { const k = online(); k.sh('git checkout -qb b && echo BUG > app.js && git commit -qam x'); k.say('x'); k.bash('git push -q origin b'); k.sh('git checkout -q main && git branch -qD b'); k.say('y'); assert.ok(!/open review/.test(k.say('pair status').reason)) })
test('a version read earlier that git no longer has is read again', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); const f = `${k.home}/state/${fs.readdirSync(`${k.home}/state`)[0]}/state.json`, s = JSON.parse(fs.readFileSync(f)); Object.values(s.readings)[0].tree = '1'.repeat(40); fs.writeFileSync(f, JSON.stringify(s)); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.equal(jobs(k), 'review review') })
test('only the user can ask for a new full reading, and it covers all that is not published', c, () => {
  const k = online(); k.say('x'); k.edit('one.js', 'let o = 1\n'); k.stop(); k.sh('git add . && git commit -qm one'); k.say('y'); k.edit('two.js', 'let t = 1\n'); k.stop(); k.sh('git add . && git commit -qm two'); assert.equal(jobs(k), 'review review'); assert.ok(k.reason(k.pre('CronCreate', { prompt: 'pair reread' })))
  assert.match(k.say('pair reread').hookSpecificOutput.additionalContext, /full reading/); assert.notEqual(k.agent(push).code, 0); assert.match(k.stop().systemMessage, /APPROVED for push/); assert.equal(jobs(k), 'review review review'); assert.match(last(k), /one\.js[\s\S]*two\.js/); assert.equal(k.stop(), null); assert.equal(k.agent(push).code, 0)
})
test('when the push itself is refused, the user gets the command', c, () => { const k = online(); k.say('x'); k.sh('echo 2 > app.js && git commit -qam x'); const m = k.bash(push).post; assert.match(m, /now approved/); assert.match(m, /not published/); assert.ok(m.includes(`cd '${k.repo}' && ${push}`), m) })
