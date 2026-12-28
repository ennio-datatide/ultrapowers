// One reading is kept until its points are settled: a plan, a message or the end of a turn never starts it over.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { big, kit } from './kit.mjs'
const c = { concurrency: true }, push = 'git push -q origin main', out = `git add -A && git commit -qm w; ${push}`
const online = () => { const k = kit(); assert.equal(k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main').code, 0); return k }
const jobs = k => k.calls().map(x => x.split(' ')[1]).filter(x => /^re/.test(x)).join(' '), last = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8')
const parts = k => last(k).slice(last(k).search(/\n(OLDER WORK|DIFF)\n/)).split('\nREAD BEFORE\n')[0], files = k => fs.readFileSync(`${k.t}/last-files`, 'utf8') // the code to judge, without the list of files kept back and without what is only shown to see that it all fits
const bad = () => { const k = online(); k.sh('echo BUG > app.js && git commit -qam x'); k.say('publish'); assert.match(k.bash(push).post, /found problems/); return k }
const capped = () => { const k = bad(); for (const n of [2, 3]) { k.edit('app.js', `BUG ${n}\n`); k.bash(out) } assert.equal(jobs(k), 'review recheck recheck'); return k }

// The options Pair told Claude to offer, read from what it keeps, and a choice made in the menu.
const option = (k, which) => { const m = k.bash('git push -q origin HEAD:look --dry-run').post + (k.stop()?.reason || ''), x = m.match(/these three options: "([^"]+)", "([^"]+)", "([^"]+)"/); return x[['', 'accept', 'more', 'leave'].indexOf(which)] }
const pick = (k, a) => k.hook('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: {}, tool_response: { answers: { 'What now?': a } } })?.hookSpecificOutput?.additionalContext || ''
test('a release with a plan for the fixes, the limit and a new message is read whole once, then goes out', c, () => {
  const k = bad(); k.plan(k.edit('n.js', big()).post); k.edit('n.js', big()); k.edit('app.js', 'BUG 2\n'); k.bash(out); k.edit('app.js', 'BUG 3\n'); k.bash(out); assert.match(k.stop().reason, /NOT APPROVED/)
  k.say(option(k, 'more')); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED for push/); assert.equal(jobs(k), 'review recheck recheck recheck'); k.sh('git add -A && git commit -qm f'); assert.equal(k.bash(push).code, 0); assert.equal(jobs(k), 'review recheck recheck recheck')
})
test('a plan for the fixes keeps the reading, and the check sees the plan', c, () => { const k = bad(); k.plan(k.edit('n.js', big()).post); k.edit('n.js', big()); k.edit('app.js', 'let a = 2\n'); assert.match(k.bash(out).post, /now approved/); assert.equal(jobs(k), 'review recheck'); assert.match(last(k), /new instructions[\s\S]*PLAN\nthe plan/) })
test('after the limit no message opens a check, only the choice of one more repair, and only one', c, () => {
  const k = capped(); k.stop(); for (const q of ['what happened?', 'fix it']) { k.say(q); k.edit('app.js', `BUG ${q}\n`); assert.match(k.stop().systemMessage, /NOT APPROVED[\s\S]*Claude asks you/) } assert.equal(jobs(k), 'review recheck recheck')
  pick(k, option(k, 'more')); k.edit('app.js', 'BUG 4\n'); assert.match(k.stop().reason, /NOT APPROVED/); k.edit('app.js', 'BUG 5\n'); assert.match(k.stop().systemMessage, /NOT APPROVED/); assert.equal(jobs(k), 'review recheck recheck recheck')
})
test('accepting in the menu names the danger and lets out that exact version only', c, () => {
  const k = capped(); k.stop(); k.sh('git commit -qam w'); assert.match(option(k, 'accept'), /^Accept the risk of lost data \(\w{6}\)$/); pick(k, 'Accept it as it is'); k.say(`${option(k, 'accept')} what does this mean?`); pick(k, 'Accept the risk of lost data (000000)'); assert.notEqual(k.agent(push).code, 0)
  assert.match(pick(k, option(k, 'accept')), /The user accepted/); assert.equal(k.agent(push).code, 0); k.edit('app.js', 'BUG 9\n'); k.sh('git commit -qam z'); assert.notEqual(k.agent(push).code, 0)
})
test('leaving it for now ends the question', c, () => {
  const k = capped(); assert.match(pick(k, option(k, 'leave') + ' (Recommended)'), /leaves main for now/); const x = k.stop(); assert.notEqual(x?.decision, 'block'); assert.notEqual(k.agent(push).code, 0)
})
test('the readings already used go along to another copy of the project', c, () => {
  const k = bad(); k.edit('app.js', 'BUG 2\n'); k.bash(out); k.sh('git worktree add -q ../wt -b w'); const cmd = 'git -C ../wt push -q origin w'; assert.match(k.bash(cmd).post, /found problems/); assert.equal(jobs(k), 'review recheck')
  k.sh('cd ../wt && echo BUG 3 > app.js && git commit -qam n'); assert.match(k.bash(cmd).post, /NOT APPROVED/); assert.equal(jobs(k), 'review recheck recheck')
})
test('a secret taken away after the last reading leaves nothing to decide', c, () => {
  const k = bad(); k.write('.env.production', 'KEY=1\n'); for (const x of ['BUG 2\n', 'let a = 2\n']) { k.edit('app.js', x); k.stop() } assert.equal(jobs(k), 'review recheck recheck'); fs.rmSync(`${k.repo}/.env.production`); assert.match(k.stop().systemMessage, /APPROVED for push/)
})
test('a plan over approved work that is not online yet is read together once', c, () => {
  const k = online(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam a'); k.say('more'); k.plan(k.edit('n.js', big()).post); k.edit('n.js', big()); assert.match(k.stop().systemMessage, /APPROVED for push[\s\S]*Works: 1 of 1/); const n = jobs(k); k.sh('git add . && git commit -qm n'); assert.equal(k.bash(push).code, 0); assert.equal(jobs(k), n)
})
test('another copy goes on with a reading whose first version was never committed', c, () => {
  const k = online(); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); k.edit('app.js', 'BUG 2\n'); k.sh('git commit -qam two'); k.stop(); assert.equal(jobs(k), 'review recheck'); k.sh('git worktree add -q ../wt -b w'); const cmd = 'git -C ../wt push -q origin w'
  assert.match(k.bash(cmd).post, /found problems/); k.sh('cd ../wt && echo ok > app.js && git commit -qam three'); assert.match(k.bash(cmd).post, /now approved/); assert.equal(jobs(k), 'review recheck recheck')
})
test('the same code gets no new readings in another copy of the project', c, () => {
  const k = capped(); k.stop(); assert.equal(k.sh('git worktree add -q ../wt -b w').code, 0); const cmd = 'git -C ../wt push -q origin w'; assert.match(k.bash(cmd).post, /NOT APPROVED/); assert.notEqual(k.agent(cmd).code, 0); assert.equal(jobs(k), 'review recheck recheck')
})
test('after a question the open points can still be accepted', c, () => { const k = capped(); k.stop(); k.say('what happened?'); k.stop(); assert.notEqual(k.say('pair accept').decision, 'block'); assert.equal(k.agent(push).code, 0) })
test('new work asked for while points are open is checked as new work', c, () => {
  const k = bad(); k.say('NEWWISH also add a login'); k.edit('app.js', 'let a = 2\n'); k.edit('login.js', 'let l = 1\n'); k.stop(); assert.equal(jobs(k), 'review recheck'); assert.match(last(k), /new instructions/); assert.match(last(k), /NEWWISH/); assert.match(last(k).split('\nDIFF\n')[1], /login\.js/)
  const q = bad(); q.edit('app.js', 'let a = 2\n'); q.stop(); assert.ok(!/new instructions/.test(last(q)))
})
test('a changed plan is checked even when the code did not change', c, () => { const k = kit(); k.say('x'); k.plan(k.edit('n.js', big()).post); k.edit('n.js', 'BUG\n' + big()); k.stop(); const f = `${k.home}/state/${fs.readdirSync(`${k.home}/state`)[0]}/state.json`, s = JSON.parse(fs.readFileSync(f)); s.planText = 'ANOTHER PLAN'; fs.writeFileSync(f, JSON.stringify(s)); k.stop(); assert.equal(jobs(k), 'review recheck'); assert.match(last(k), /ANOTHER PLAN/) })
test('approving one change does not let older unread work out', c, () => {
  const k = online(); k.sh('echo 1 > old.js && git add . && git commit -qm old'); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); k.say('go on'); k.edit('app.js', 'let a = 2\n'); const m = k.stop().systemMessage; assert.match(m, /APPROVED, this change only/); assert.ok(!/for push/.test(m))
  k.sh('git commit -qam y'); assert.match(k.bash(push).post, /now approved/); assert.match(parts(k), /old\.js/); assert.ok(!/app\.js/.test(parts(k))); assert.match(last(k), /in another version/); assert.equal(jobs(k), 'review recheck review'); assert.equal(k.agent(push).code, 0)
})
test('a reading made for one destination does not count for one that has less', c, () => {
  const k = online(); k.sh('echo 1 > one.js && git add . && git commit -qm one && git push -q origin main; echo BUG > app.js && git commit -qam x'); k.say('publish'); k.bash(push); k.sh('git init -q --bare -b main ../new.git && git remote set-url origin ../new.git'); k.edit('app.js', 'let a = 2\n'); k.bash(out); assert.equal(jobs(k), 'review recheck'); assert.match(parts(k), /one\.js/)
})
test('points on code that went back to what is published are gone', c, () => { const k = online(); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); k.sh('git checkout app.js'); k.stop(); k.say('y'); assert.ok(!/open review/.test(k.say('pair status').reason)) })
test('points of a branch that was deleted are gone', c, () => { const k = online(); k.sh('git checkout -qb b && echo BUG > app.js && git commit -qam x'); k.say('x'); k.bash('git push -q origin b'); k.sh('git checkout -q main && git branch -qD b'); k.say('y'); assert.ok(!/open review/.test(k.say('pair status').reason)) })
test('a version read earlier that git no longer has is read again', c, () => { const k = kit(); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); const f = `${k.home}/state/${fs.readdirSync(`${k.home}/state`)[0]}/state.json`, s = JSON.parse(fs.readFileSync(f)); Object.values(s.readings)[0].tree = '1'.repeat(40); fs.writeFileSync(f, JSON.stringify(s)); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.equal(jobs(k), 'review review') })
test('only the user can ask for a new full reading, and it covers all that is not published', c, () => {
  const k = online(); k.say('x'); k.edit('one.js', 'let o = 1\n'); k.stop(); k.sh('git add . && git commit -qm one'); k.say('y'); k.edit('two.js', 'let t = 1\n'); k.stop(); k.sh('git add . && git commit -qm two'); assert.equal(jobs(k), 'review review'); assert.ok(k.reason(k.pre('CronCreate', { prompt: 'pair reread' })))
  assert.match(k.say('pair reread').hookSpecificOutput.additionalContext, /full reading/); assert.notEqual(k.agent(push).code, 0); assert.match(k.stop().systemMessage, /APPROVED for push/); assert.equal(jobs(k), 'review review review'); assert.match(last(k), /one\.js[\s\S]*two\.js/); assert.equal(k.stop(), null); assert.equal(k.agent(push).code, 0)
})
test('when the push itself is refused, Claude asks and never sends the user to a terminal', c, () => { const k = online(); k.say('x'); k.sh('echo 2 > app.js && git commit -qam x'); const m = k.bash(push).post; assert.match(m, /now approved/); assert.match(m, /not published/); assert.match(m, /question menu/); assert.match(m, /do not send the user to a terminal/); assert.match(m, /same push again/) })

const answer = (k, m) => { k.edit(m.match(/\/\S+rebuttal\.md/)[0], 'PROVEN FALSE'); return k.stop()?.systemMessage || '' }
const one = () => { const k = online(); k.sh('echo 1 > one.js && git add . && git commit -qm one && git push -q origin main'); k.say('x'); return k }
const elsewhere = k => k.sh('git init -q --bare -b main ../new.git && git remote set-url origin ../new.git')
const from = (k, s, f, text) => { const i = { ...s, tool_name: 'Write', tool_input: { file_path: `${k.repo}/${f}`, content: text } }; k.hook('PreToolUse', i); k.write(f, text); k.hook('PostToolUse', i); return k.hook('Stop', s) }

test('a reading or an approval from the end of a turn does not let older code out to another destination', c, () => {
  const k = one(); k.edit('app.js', 'BUG\n'); k.stop(); elsewhere(k); k.edit('app.js', 'let a = 2\n'); assert.match(k.bash(out).post, /now approved/); assert.match(parts(k), /one\.js/); assert.equal(jobs(k), 'review recheck'); assert.equal(k.agent(push).code, 0)
  const q = one(); q.edit('app.js', 'let a = 2\n'); assert.match(q.stop().systemMessage, /for push/); q.sh('git commit -qam y'); elsewhere(q); assert.match(q.bash(push).post, /now approved/); assert.match(parts(q), /one\.js/); assert.equal(q.agent(push).code, 0)
})
test('an approval of 2.8.0 says nothing about older code; one new reading settles it', c, () => {
  const k = one(); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam y'); for (const f of fs.readdirSync(`${k.home}/approved`, { recursive: true }).filter(x => /read\.jsonl$/.test(x))) fs.rmSync(`${k.home}/approved/${f}`)
  elsewhere(k); assert.match(k.bash(push).post, /now approved/); assert.match(parts(k), /one\.js/); assert.equal(k.agent(push).code, 0); assert.equal(jobs(k), 'review review')
})
test('an approval for one destination keeps the points found for another', c, () => {
  const k = online(); k.sh('echo BUG > one.js && git add . && git commit -qm one && git push -q origin main; git init -q --bare -b main ../new.git && git remote add new ../new.git'); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /for push/); k.sh('git commit -qam y'); assert.equal(k.agent(push).code, 0)
  assert.match(answer(k, k.bash('git push -q new main').post), /for push/); assert.equal(jobs(k), 'review review recheck'); assert.equal(k.agent('git push -q new main').code, 0)
})
const forked = () => { // a: main plus fa.js. b: main plus fb.js. Here: both merged
  const k = online(); k.sh('printf "1\\n2\\n3\\n4\\n5\\n" > both.js && git add . && git commit -qm z && git push -q origin main && git init -q --bare -b main ../b.git && git remote add b ../b.git && git checkout -qb b && sed -i.x s/5/FIVE/ both.js && rm both.js.x && echo 1 > fb.js && git add . && git commit -qm fb && git push -q b b:main; git checkout -q main && sed -i.x s/1/ONE/ both.js && rm both.js.x && echo 1 > fa.js && git add . && git commit -qm fa && git push -q origin main; git merge -q --no-edit b'); assert.match(k.sh('cat both.js').out, /ONE[\s\S]*FIVE/); k.say('x'); return k
}
test('approved for one destination, then for one that has other work, then for the first again', c, () => {
  const k = forked(); assert.match(k.bash(push).post, /now approved/); assert.match(parts(k), /fb\.js/); assert.match(k.bash('git push -q b main').post, /now approved/); assert.match(parts(k), /fa\.js/); for (const d of ['origin', 'b']) assert.equal(k.agent(`git push -q ${d} main`).code, 0); assert.equal(jobs(k), 'review review')
})
test('an open reading taken to a destination with other work shows only what that one lacks', c, () => {
  const k = forked(); k.sh('echo BUG > app.js && echo 1 > done.js && git add . && git commit -qm w'); k.bash(push); k.edit('app.js', 'let a = 2\n'); k.sh('git commit -qam f'); assert.match(k.bash('git push -q b main').post, /now approved/)
  const old = parts(k).split('\nDIFF\n')[0]; assert.match(old, /fa\.js/); assert.match(old, /\+ONE/); assert.ok(!/fb\.js|done\.js|-FIVE|-5/.test(old), old); assert.equal(jobs(k), 'review recheck')
})
test('work approved in an earlier turn is not judged again for a new destination', c, () => {
  const k = online(); k.say('x'); k.edit('first.js', 'let f = 1\n'); k.stop(); k.sh('git add . && git commit -qm f'); k.say('y'); k.edit('app.js', 'BUG\n'); k.stop(); elsewhere(k); k.edit('app.js', 'let a = 2\n'); assert.match(k.bash(out).post, /now approved/); assert.match(parts(k), /user\.js/); assert.ok(!/first\.js/.test(parts(k)))
})
test('work that is on another branch there, and that nobody read, is read before it goes to this one', c, () => {
  const k = online(); k.sh('printf "GUARD\\nshop\\n" > shop.js && git add . && git commit -qm g && git push -q origin main; echo shop > shop.js && git commit -qam d && git push -q origin HEAD:preview'); k.say('x')
  assert.match(k.bash(push).post, /now approved/); assert.match(parts(k), /-GUARD/); assert.equal(k.agent(push).code, 0)
})
test('approved work goes to an older branch of the same remote after reading only the rest', c, () => {
  const k = one(); k.sh('git push -q origin HEAD~1:refs/heads/release'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam y'); assert.match(k.bash('git push -q origin main:release').post, /now approved/); assert.match(parts(k), /one\.js/); assert.ok(!/app\.js/.test(parts(k))); assert.equal(k.agent('git push -q origin main:release').code, 0)
})
test('a version a new reading rejected does not get its old approval back', c, () => {
  const k = online(); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /for push/); k.sh('git commit -qam a'); k.say('pair reread'); fs.writeFileSync(`${k.t}/later-bad`, ''); assert.equal(k.stop().decision, 'block'); fs.rmSync(`${k.t}/later-bad`); k.edit('app.js', 'let a = 3\n'); assert.match(k.stop().systemMessage, /for push/); k.sh('git checkout -q app.js'); const n = k.calls().length; assert.match(k.bash(push).post, /found problems/); assert.equal(k.calls().length, n); assert.notEqual(k.agent(push).code, 0)
})
test('a push hook that does not name the remote proves nothing about it', c, () => {
  const k = one(); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam y'); const tip = k.sh('git rev-parse HEAD').out.trim(), was = k.sh('git rev-parse HEAD~1').out.trim(), old = there => k.agent(`echo 'refs/heads/main ${tip} refs/heads/main ${there}' | ${process.execPath} ${k.raw.PAIR} git-hook pre-push`).code
  assert.notEqual(old('0'.repeat(40)), 0); assert.equal(old(was), 0)
})
test('an answer to a point on committed code is checked, after a reread and after a push', c, () => {
  const k = online(); k.sh('echo BUG > app.js && git commit -qam x'); k.say('pair reread'); assert.match(answer(k, k.stop().reason), /for push/); const q = online(); q.sh('echo BUG > app.js && git commit -qam x'); q.say('publish'); assert.match(answer(q, q.bash(push).post), /for push/); for (const x of [k, q]) { assert.equal(jobs(x), 'review recheck'); assert.equal(x.agent(push).code, 0) }
})
test('points on code the user published in the meantime are gone', c, () => { const k = bad(); assert.equal(k.user(push).code, 0); assert.equal(k.stop(), null); assert.ok(!/open review/.test(k.say('pair status').reason)) })
test('a reread leaves out what the user made between turns', c, () => {
  const k = online(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam y'); k.write('notes.md', 'PRIVATE\n'); k.write('user.js', 'PRIVATE\n'); k.say('pair reread'); assert.match(k.stop().systemMessage, /for push/); assert.equal(jobs(k), 'review review'); assert.ok(!(last(k) + files(k)).includes('PRIVATE')); assert.equal(k.agent(push).code, 0)
})
test('a session opened in the folder above shares the limit', c, () => {
  const k = capped(), s2 = { session_id: 's2', cwd: k.t }; k.stop(); k.hook('UserPromptSubmit', { ...s2, prompt: 'fix it' }); from(k, s2, 'app.js', 'BUG 4\n'); from(k, { session_id: 's1', cwd: k.repo }, 'app.js', 'BUG 5\n'); assert.equal(jobs(k), 'review recheck recheck')
  k.say(option(k, 'more')); assert.match(from(k, s2, 'app.js', 'let a = 2\n').systemMessage, /another chat/); assert.match(k.stop().systemMessage, /for push/) // the chat that started it hears how it ends
})
test('a push that takes older work along keeps the open points and the count', c, () => {
  const k = online(); k.sh('echo 1 > old.js && echo HUSH > .env.production && git add . && git commit -qm old'); k.say('x'); k.edit('done.js', 'let d = 1\n'); k.edit('app.js', 'BUG\n'); k.stop(); k.sh('git add . && git commit -qm w'); assert.match(k.bash(push).post, /Nothing changed/); assert.equal(jobs(k), 'review')
  k.edit('app.js', 'BUG 2\n'); assert.match(k.bash(out).post, /found problems/); assert.match(last(k), /OPEN FINDINGS\n1\. x: bug/); assert.match(parts(k), /OLDER WORK\n[\s\S]*old\.js[\s\S]*\nDIFF\n/); assert.ok(!/done\.js/.test(parts(k))); assert.ok(!(last(k) + files(k)).includes('HUSH'))
  k.edit('app.js', 'BUG 3\n'); k.bash(out); assert.ok(!/OLDER WORK/.test(parts(k))); k.edit('app.js', 'BUG 4\n'); assert.match(k.bash(out).post, /NOT APPROVED/); assert.equal(jobs(k), 'review recheck recheck')
})
test('a version with a problem that was fixed later does not count as read', c, () => {
  const k = online(); k.say('x'); k.edit('app.js', 'BUG\n'); k.sh('git commit -qam bad'); k.stop(); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /for push/); k.sh('git commit -qam good && git checkout -qb old HEAD~1 && echo 1 > other.js && git add . && git commit -qm other'); assert.match(k.bash('git push -q origin old').post, /found problems/); assert.match(parts(k), /\+BUG/)
})
test('a new destination is shown the files it lacks as they go out, not an older version with a problem since fixed', c, () => {
  const k = kit(); k.sh('echo BUG > app.js && git commit -qam x && git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main'); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /for push/); k.sh('git commit -qam y'); elsewhere(k); assert.match(k.bash(push).post, /now approved/); assert.match(parts(k), /user\.js/); assert.ok(!/BUG/.test(parts(k))); assert.equal(k.agent(push).code, 0)
})
test('a destination with another version of a file gets that file read as it changes there', c, () => {
  const k = forked(); k.sh('echo BUG > app.js && sed -i.x s/3/SETTLED/ both.js && rm both.js.x && git commit -qam w'); assert.match(k.bash(push).post, /found problems/); k.edit('app.js', 'let a = 2\n'); k.sh('git commit -qam f'); assert.match(k.bash('git push -q b main').post, /now approved/); assert.match(parts(k), /\+ONE/); assert.match(parts(k), /\+SETTLED/); assert.equal(k.agent('git push -q b main').code, 0)
})
test('a file with secrets in the history waits for the user through the end of a turn and a question, and only while it is there', c, () => {
  const waits = () => { const k = online(); k.say('x'); k.sh('echo K=1 > .env.production && git add . && git commit -qm s && git rm -q .env.production && git commit -qm r'); assert.match(k.bash(push).post, /\.env\.production/); k.stop(); k.say('what is that?'); k.stop(); return k }
  const k = waits(); assert.notEqual(k.agent(push).code, 0); assert.match(k.say('pair accept').hookSpecificOutput.additionalContext, /accepted/); assert.equal(k.agent(push).code, 0)
  const q = waits(); q.sh('git reset -q --hard origin/main'); q.say('done'); assert.match(q.say('pair accept').reason, /Nothing is waiting/)
})
test('a project without a first commit, or without a branch, keeps its reading across messages', c, () => {
  for (const start of ['rm -rf .git/refs/heads/main .git/logs && git rm -rq --cached .', 'git checkout -q --detach']) { const k = kit(); k.sh(start); k.say('x'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block'); k.say('why?'); assert.equal(k.stop().decision, 'block'); assert.equal(jobs(k), 'review', start); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.equal(jobs(k), 'review recheck', start) }
})
test('Claude knows what to tell the user when a push of a version approved earlier is refused', c, () => {
  const k = online(); assert.equal(k.say('x'), null); k.edit('app.js', 'let a = 2\n'); k.stop(); const m = k.say('publish it').hookSpecificOutput.additionalContext; assert.match(m, /approved for push, not published/); assert.match(m, /permissions refuse/); assert.match(m, /question menu/); k.sh('git commit -qam y'); assert.equal(k.agent(push).code, 0); assert.equal(k.say('thanks'), null)
})
test('a file read as new does not count where it replaces another version', c, () => {
  const k = online(); k.sh('printf "GUARD\\nshop\\n" > shop.js && git add . && git commit -qm g && git init -q --bare -b main ../b.git && git remote add b ../b.git && git push -q b main; git rm -q shop.js && git commit -qm d && git push -q origin main'); k.say('x'); k.edit('shop.js', 'shop\n'); k.stop(); k.sh('git add . && git commit -qm n'); assert.match(k.bash('git push -q b main').post, /now approved/); assert.match(parts(k), /-GUARD/); assert.equal(k.agent('git push -q b main').code, 0)
})
test('a line removed, or a file made executable, before the first reading is shown before the push', c, () => {
  const k = online(); k.sh('printf "1\\nGUARD\\n3\\n" > run.sh && git add . && git commit -qm r && git push -q origin main; printf "1\\n3\\n" > run.sh && chmod +x run.sh && git commit -qam x'); k.say('x'); k.edit('run.sh', '1\n3\nMORE\n'); assert.match(k.stop().systemMessage, /this change only/); k.sh('git commit -qam y'); assert.match(k.bash(push).post, /now approved/); assert.match(parts(k), /new mode 100755/); assert.match(parts(k), /-GUARD/)
  const q = online(); q.sh('echo 1 > run.sh && git add . && git commit -qm r && git push -q origin main; chmod +x run.sh && git commit -qam x'); q.say('x'); q.edit('run.sh', '1\n2\n'); q.stop(); q.sh('git commit -qam y'); assert.match(q.bash(push).post, /now approved/); assert.match(parts(q), /new mode 100755/)
})
test('a very long file that was partly read can still go out', c, () => {
  const k = online(), rows = (...x) => ['first', ...x, ...Array.from({ length: 250000 }, () => 'z')].join('\n') + '\n'; k.write('long.txt.js', rows()); k.sh('git add . && git commit -qm l && git push -q origin main'); k.write('long.txt.js', rows('OLDER')); k.sh('git commit -qam x'); k.say('x'); k.edit('long.txt.js', rows('OLDER') + 'LATER\n'); assert.match(k.stop().systemMessage, /this change only/); k.sh('git commit -qam y'); assert.match(k.bash(push).post, /now approved/); assert.match(parts(k), /\+OLDER/); assert.equal(k.agent(push).code, 0)
})
test('before a push Claude is told what to do if permissions refuse it, without calling it approved', c, () => {
  const k = online(); k.say('x'); k.sh('echo 2 > app.js && git commit -qam x'); for (const typed of [push, `true && ${push}`]) { const m = k.pre('Bash', { command: typed }).hookSpecificOutput.additionalContext; assert.match(m, /it was not published/); assert.match(m, /question menu/); assert.ok(!/approved/.test(m), m) }
})
test('an approval never turns into a push nobody asked for, and repeats no address or command', c, () => {
  const held = (typed, after = typed) => { const k = one(); k.edit('app.js', 'let a = 2\n'); k.sh('git commit -qam x && git tag v1'); k.hook('PreToolUse', { tool_name: 'Bash', tool_input: { command: typed } }); k.agent(typed); const kept = fs.readdirSync(`${k.home}/wanted`).map(f => fs.readFileSync(`${k.home}/wanted/${f}`, 'utf8')).join(''), m = k.bash(after).post; assert.match(m, /now approved/); assert.match(m, /publish nothing/); assert.ok(!/`git push|o\.git/.test(m + kept), m + kept) }
  held(push, 'git status --short'); held(`${push} --dry-run`); held('git push -q \\\n --dry-run origin main'); held('git push -q "$PWD/../o.git" main'); held(`${push} -oci.skip`); held('git push -q --atomic origin main v1'); held('git push -qu origin main:feature')
})
test('a branch that is online without being followed is not called unpublished', c, () => {
  const k = online(); k.sh('git checkout -qb f'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam y'); assert.match(k.say('and?').hookSpecificOutput.additionalContext, /not published/); assert.equal(k.agent('git push -q origin f').code, 0); assert.equal(k.say('thanks'), null)
})
test('a push over work this computer does not have is stopped until it is here', c, () => {
  const k = one(); k.sh('git clone -q ../o.git ../other && cd ../other && git config user.email a@b.c && git config user.name a && echo THEIRS > their.js && git add . && git commit -qm t && git push -q origin main'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam y')
  const x = k.agent('git push -qf origin main'); assert.notEqual(x.code, 0); assert.match(x.out, /not on this computer/); k.sh('git fetch -q'); assert.match(k.bash('git push -qf origin main').post, /now approved/); assert.match(parts(k), /-THEIRS/)
})
test('work read in separate versions gets one short reading of how it fits together, then goes out', c, () => {
  const k = online(); k.sh('git checkout -qb a'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam a && git checkout -q main && git checkout -qb b'); k.edit('user.js', 'let u = 2\n'); k.stop(); k.sh('git commit -qam b && git checkout -q main && git merge -q a && git merge -q --no-edit b'); const n = k.calls().length
  assert.match(k.bash(push).post, /now approved/); assert.equal(k.calls().length, n + 1); assert.match(last(k), /READ BEFORE\n[\s\S]*\+let a = 2[\s\S]*\+let u = 2/); assert.match(last(k), /as a whole/); assert.equal(k.agent(push).code, 0)
})
// app.js needs what lib.js got in the same reading; without it the version is broken.
const split = (k, lib) => { k.edit('app.js', 'help()\n'); k.sh('git commit -qam one'); k.edit('lib.js', lib); assert.match(k.stop().systemMessage, /for push/); k.sh('git add . && git commit -qm two') }
test('a part of a change that was read as a whole is read as it goes out', c, () => {
  const k = online(); k.say('x'); split(k, 'let help\n'); const n = k.calls().length; k.bash('git push -q origin HEAD~1:main'); assert.equal(k.calls().length, n + 1); assert.match(last(k), /READ BEFORE\n[\s\S]*\+help\(\)/); assert.equal(k.agent(push).code, 0)
  const q = online(); q.say('x'); q.edit('lib.js', 'v1\n'); q.stop(); q.sh('git add . && git commit -qm lib && git push -q origin main'); split(q, 'v2 help\n'); const m = q.calls().length; q.bash('git push -q origin HEAD~1:main'); assert.equal(q.calls().length, m + 1, 'an older approval of lib.js proves nothing')
})
test('a new file next to a part of an approved change does not hide that something is missing', c, () => {
  const k = online(); k.say('x'); split(k, 'let help\n'); k.sh('git checkout -q HEAD~1 && git checkout -qb part && echo 1 > new.js && git add . && git commit -qm new'); k.bash('git push -q origin part'); assert.match(last(k), /\+help\(\)/); assert.match(last(k), /as a whole/); assert.match(parts(k), /new\.js/)
})
test('code approved under one plan is shown again when another plan goes out', c, () => {
  const k = online(); k.say('x'); k.plan(k.edit('n.js', big()).post); k.edit('n.js', big()); k.stop(); k.sh('git add . && git commit -qm n'); const f = `${k.home}/state/${fs.readdirSync(`${k.home}/state`)[0]}/state.json`, s = JSON.parse(fs.readFileSync(f)); Object.assign(s, { planText: 'ANOTHER PLAN', phase: 'open', planDone: false }); fs.writeFileSync(f, JSON.stringify(s)); k.sh('echo 1 > m.js && git add . && git commit -qm m')
  k.bash(push); assert.match(last(k), /ANOTHER PLAN/); assert.match(last(k).split('READ BEFORE\n')[1], /b\/n\.js/); assert.match(last(k), /what the user asked and the plan says now/)
})
test('a plan that changes while points are open shows the rest of the change again before a push, as read', c, () => {
  const k = online(); k.sh('echo BUG > app.js && echo 1 > n.js && git add . && git commit -qm x'); k.say('publish'); assert.match(k.bash(push).post, /found problems/); k.plan(k.edit('z.js', big()).post); k.edit('app.js', 'let a = 2\n'); assert.match(k.bash(out).post, /now approved/); assert.equal(jobs(k), 'review recheck'); assert.ok(!/n\.js/.test(parts(k))); assert.match(last(k).split('READ BEFORE\n')[1], /b\/n\.js/)
})
test('an unrelated edit does not make a part of an approved change ready to go out', c, () => {
  const k = online(); k.say('x'); split(k, 'let help\n'); k.sh('git checkout -qb part HEAD~1'); k.say('y'); k.edit('new.js', '1\n'); assert.ok(!/for push/.test(k.stop().systemMessage)); k.sh('git add . && git commit -qm new'); assert.notEqual(k.agent('git push -q origin part').code, 0); assert.match(k.bash('git push -q origin part').post, /now approved/); assert.match(last(k).split('READ BEFORE\n')[1], /\+help\(\)/)
})
test('work that grows turn by turn is ready to go out without another reading', c, () => {
  const k = online(); for (const n of [1, 2, 3]) { k.say(`step ${n}`); k.edit(`f${n}.js`, `${n}\n`); assert.match(k.stop().systemMessage, /for push/); if (n < 3) k.sh(`git add . && git commit -qm ${n}`) } k.sh('git add . && git commit -qm 3'); assert.equal(k.agent(push).code, 0)
})
test('a secret that waits for the user still waits after other work', c, () => {
  const k = online(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('git commit -qam y && echo K=1 > .env.production && git add -f . && git commit -qm s && git rm -q .env.production && git commit -qm r'); assert.match(k.bash(push).post, /\.env\.production/)
  k.edit('app.js', 'let a = 3\n'); assert.ok(!/for push/.test(k.stop()?.systemMessage || '')); assert.ok(!/approved for push/.test(JSON.stringify(k.say('ready?')))); assert.match(k.say('pair status').reason, /open review/)
})
test('a secret that waits for the user is not called approved', c, () => {
  const k = online(); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /for push/); k.sh('git commit -qam y && echo K=1 > .env.production && git add -f . && git commit -qm s && git rm -q .env.production && git commit -qm r'); assert.match(k.bash(push).post, /\.env\.production/); assert.ok(!/approved for push/.test(JSON.stringify(k.say('and now?')))); assert.notEqual(k.agent(push).code, 0)
})
test('points on one commit pushed by itself are kept through a question', c, () => {
  const k = online(); k.sh('echo BUG > app.js && git commit -qam x && echo 1 > z.js && git add . && git commit -qm z'); k.say('x'); assert.match(k.bash('git push -q origin HEAD~1:main').post, /found problems/); k.say('what does that mean?'); assert.match(k.say('pair status').reason, /open review/)
})
const fees = () => { const k = online(); k.sh('echo "fee 5" > fee.js && git add . && git commit -qm f && git push -q origin main'); return k }, older = k => last(k).split('READ BEFORE\n')[1] || ''
test('a planned change is compared with what is published, also when an earlier change waits unpublished', c, () => {
  const k = fees(); k.say('x'); k.edit('fee.js', 'fee 8\n'); k.stop(); k.sh('git commit -qam 8'); k.say('new checkout, keep the published fee'); k.plan(k.edit('c.js', big()).post); k.edit('c.js', big()); k.stop(); assert.match(older(k), /-fee 5\n\+fee 8/); assert.match(last(k), /PLAN\nthe plan/)
})
test('a new plan for the fixes sees the rest of the change at the end of a turn too', c, () => {
  const k = fees(); k.sh('echo BUG > app.js && echo "fee 8" > fee.js && git commit -qam x'); k.say('publish'); assert.match(k.bash(push).post, /found problems/); k.plan(k.edit('z.js', big()).post); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.equal(jobs(k), 'review recheck'); assert.match(older(k), /-fee 5\n\+fee 8/)
})
const secret = 'echo K=1 > .env.production && git add -f . && git commit -qm s && git rm -q .env.production && git commit -qm r', silent = k => { assert.ok(!/for push/.test(k.stop()?.systemMessage || '')); assert.ok(!/approved for push/.test(JSON.stringify(k.say('ready?')))); assert.match(k.say('pair status').reason, /open review/); assert.notEqual(k.agent(push).code, 0); assert.match(k.say('pair accept').hookSpecificOutput.additionalContext, /accepted/) }
test('a secret that waits for the user survives a problem found and fixed after it', c, () => {
  const k = online(); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh(`git commit -qam y && ${secret}`); assert.match(k.bash(push).post, /\.env\.production/); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block'); k.edit('app.js', 'let a = 3\n'); silent(k)
  const q = online(); q.sh(`echo BUG > app.js && git commit -qam x && ${secret}`); q.say('x'); assert.match(q.bash(push).post, /found problems/); q.edit('app.js', 'let a = 3\n'); silent(q)
})
test('approved for one destination is not called ready for another that lacks unread work', c, () => {
  const k = online(); k.sh('git checkout -qb preview && echo 1 > other.js && git add . && git commit -qm o && git push -q origin preview && git checkout -q main && git merge -q preview'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.sh('git commit -qam a'); assert.match(k.bash('git push -q origin main:preview').post, /now approved/); k.say('y'); k.edit('app.js', 'let a = 3\n'); assert.ok(!/for push/.test(k.stop().systemMessage))
})
