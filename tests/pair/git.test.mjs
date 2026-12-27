import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { big, kit } from './kit.mjs'
const c = { concurrency: true }
const online = opts => { const k = kit(opts); assert.equal(k.sh('git init -q --bare ../o.git && git remote add origin ../o.git && git push -qu origin main').code, 0); return k }
const remote = k => k.sh('git --git-dir=../o.git show main:app.js').out, push = 'git push -q origin HEAD:main'
const work = (k, s = 'let a = 2\n') => { k.say('x'); k.edit('app.js', s) }
test('local commits are free, whoever makes them', c, () => { const k = kit(); work(k, 'BUG\n'); assert.equal(k.agent('git commit -qam x').code, 0); assert.equal(k.agent('git commit -q --amend -m y').code, 0) })
test('approved work pushes, also after amending the message', c, () => { const k = online(); work(k); k.stop(); k.agent('git commit -qam x && git commit -q --amend -m better'); const r = k.agent(push); assert.equal(r.code, 0, r.out); assert.equal(k.calls().length, 1) })
test('a refused push starts the review by itself, then goes through', c, () => {
  const k = online(); work(k); const r = k.bash(`git commit -qam x && ${push}`); assert.notEqual(r.code, 0); assert.match(r.out, /not reviewed/); assert.match(r.post, /now approved/); assert.equal(k.bash(push).code, 0); assert.equal(remote(k), 'let a = 2\n'); assert.equal(k.stop(), null); assert.equal(k.calls().length, 1)
})
test('a bad push is held until it is fixed', c, () => { const k = online(); work(k, 'BUG\n'); assert.match(k.bash(`git commit -qam x && ${push}`).post, /found problems/); assert.notEqual(k.agent(push).code, 0); k.edit('app.js', 'let a = 3\n'); assert.match(k.bash(`git commit -qam y && ${push}`).post, /now approved/); assert.equal(k.bash(push).code, 0) })
test('approving everything does not approve pushing a part', c, () => { const k = online(); work(k); k.bash('git commit -qam one'); k.edit('new.js', 'let n\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.notEqual(k.agent(push).code, 0); k.agent('git add . && git commit -qm two'); assert.equal(k.agent(push).code, 0) })
test('an older or other branch is judged by its own content', c, () => { const k = online(); k.sh('git checkout -qb old && echo BUG > app.js && git commit -qam old && git checkout -q main'); work(k); k.stop(); assert.notEqual(k.agent('git push -q origin old').code, 0) })
test('an unfinished plan cannot be pushed', c, () => { const k = online(); k.say('x'); k.plan(k.edit('n.js', big()).denied); fs.writeFileSync(`${k.t}/incomplete`, ''); k.edit('n.js', big()); assert.match(k.bash(`git add . && git commit -qm one && ${push}`).post, /found problems/); assert.notEqual(k.agent(push).code, 0) })
test('approval against no plan does not count for a plan', c, () => { const k = online(); work(k); k.stop(); k.agent('git commit -qam x'); k.say('now more'); k.plan(k.edit('n.js', big()).denied); assert.notEqual(k.agent(push).code, 0) })
test('commits by the user are read before an agent pushes them; the user pushes freely', c, () => { const k = online(); work(k); k.stop(); k.agent('git commit -qam x'); k.write('mine.js', 'BUG\n'); k.user('git add . && git commit -qm mine'); assert.notEqual(k.agent(push).code, 0); assert.equal(k.user(push).code, 0) })
test('documents push without a review, also in a new repo', c, () => { const k = online(); k.write('N.md', 'n'); assert.equal(k.agent(`git add . && git commit -qm d && ${push}`).code, 0) })
test('the first push of a new repo is reviewed whole', c, () => { const k = kit(); k.sh('git init -q --bare ../o.git && git remote add origin ../o.git'); k.say('x'); assert.match(k.bash(push).post, /now approved/); assert.equal(k.bash(push).code, 0) })
test('branches and deletions push without noise', c, () => { const k = online(); assert.equal(k.agent('git push -q origin main:refs/heads/copy').code, 0); assert.equal(k.agent('git push -q origin :copy').code, 0) })
test('approvals hold in every worktree of the repo', c, () => { const k = online(); work(k); k.stop(); k.agent('git commit -qam x && git worktree add -q ../wt -b w'); assert.equal(k.agent('git push -q origin w', `${k.t}/wt`).code, 0); assert.notEqual(k.agent('echo BUG > app.js && git commit -qam x && git push -q origin w', `${k.t}/wt`).code, 0) })
test('skipping the push check is refused; words in messages and files are not', c, () => {
  const k = online(); k.say('x'); assert.match(k.bash(`${push} --no-verify`).denied, /not allowed/); assert.match(k.bash(`git -c core.hooksPath=/dev/null push`).denied, /not allowed/)
  k.edit('app.js', 'let a = 2\n'); assert.equal(k.bash('git commit -qam "Explain git push --no-verify"').code, 0); assert.equal(k.bash(`cat <<'X'\ngit push --no-verify\nX`).code, 0)
})
test('only the user can switch it off', c, () => {
  const k = online(); k.say('x'); assert.ok(k.bash('node pair.mjs unenroll .').denied); assert.ok(k.bash('echo hi > ~/.ultrapowers/pair/config.json').denied); for (const w of ['off', 'accept', 'on']) assert.ok(k.reason(k.pre('CronCreate', { prompt: `pair ${w}` })))
  assert.ok(k.edit(`${k.home}/config.json`, '{}').denied); k.say('pair off'); k.edit('app.js', 'BUG\n'); assert.match(k.stop().systemMessage, /OFF/); assert.equal(k.agent(`git commit -qam x && ${push}`).code, 0)
  k.say('pair on'); k.edit('app.js', 'BUG 2\n'); assert.equal(k.stop().decision, 'block')
})
test('accepting open points lets that exact work out', c, () => { const k = online(); work(k, 'BUG\n'); for (let i = 0; i < 3; i++) k.stop(); k.agent('git commit -qam x'); assert.notEqual(k.agent(push).code, 0); k.say('pair accept'); assert.equal(k.agent(push).code, 0) })
test('accept goes to one repo only', c, () => { const k = kit(), b = `${k.t}/b`; k.sh(`git clone -q . ${b}`); k.pair('enroll', b); k.say('x'); assert.match(k.say('pair accept').reason, /Nothing is waiting/) })
test('repos not enrolled are untouched', c, () => { const k = kit(); assert.equal(k.hook('PreToolUse', { cwd: '/tmp', tool_name: 'Bash', tool_input: { command: 'ls' } }), null) })
test('installing clears hooks of older versions and keeps the user\'s own', c, () => {
  const k = online(), h = `${k.repo}/.git/hooks`; fs.writeFileSync(`${h}/pre-commit`, '#!/bin/sh\n# ultrapowers pair\nexit 1\n', { mode: 0o755 }); fs.writeFileSync(`${h}/pre-push.before-pair`, '#!/bin/sh\necho mine ran >&2\n', { mode: 0o755 }); assert.equal(k.pair('enroll', k.repo).code, 0)
  assert.ok(!fs.existsSync(`${h}/pre-commit`)); assert.match(k.user('git push origin main:refs/heads/z').out, /mine ran/); assert.equal(k.pair('unenroll', k.repo).code, 0); assert.match(fs.readFileSync(`${h}/pre-push`, 'utf8'), /mine ran/)
  const g = kit(); fs.rmSync(g.repo, { recursive: true }); assert.equal(g.pair('unenroll', g.repo).code, 0)
})
test('older unpublished commits are read before the first push', c, () => { const k = online(); k.sh('echo BUG > old.js && git add . && git commit -qm old'); work(k); assert.match(k.stop().systemMessage, /APPROVED/); assert.match(k.bash(`git commit -qam x && ${push}`).post, /found problems/); assert.notEqual(k.agent(push).code, 0) })
test('a bad commit hidden by a later uncommitted fix does not get out', c, () => { const k = online(); work(k, 'BUG\n'); k.bash('git commit -qam bad'); k.edit('app.js', 'let a = 1\n'); k.edit('other.js', 'let o\n'); assert.match(k.stop().systemMessage, /APPROVED/); k.agent('git add other.js && git commit -qm other'); assert.notEqual(k.agent(push).code, 0) })
test('a local branch as upstream proves nothing', c, () => { const k = online(); k.sh('git checkout -qb base && echo BUG > app.js && git commit -qam b && git checkout -q --track -b feat base'); assert.notEqual(k.agent('git push -q origin feat').code, 0) })
test('build lists in text files are code', c, () => { const k = online(); k.write('requirements.txt', 'evil\n'); assert.notEqual(k.agent(`git add . && git commit -qm r && ${push}`).code, 0) })
test('push and end of turn continue one reading', c, () => { const k = online(); work(k, 'BUG\n'); k.bash(`git commit -qam x && ${push}`); k.edit('app.js', 'let a = 3\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.deepEqual(k.calls(), ['codex review', 'codex recheck']); assert.equal(k.agent(`git commit -qam y && ${push}`).code, 0) })
test('another branch gets its own full reading, and keeps its findings', c, () => {
  const k = online(); k.sh('for b in one two; do git checkout -q -b $b main && echo "BUG $b" > app.js && git commit -qam $b; done; git checkout -q main'); k.say('x'); k.bash('git push -q origin one'); k.bash('git push -q origin two'); assert.deepEqual(k.calls(), ['codex review', 'codex review'])
  assert.equal(k.stop(), null); assert.match(k.bash('git push -q origin one').post, /Nothing changed/); assert.match(k.bash('git push -q origin one').post, /pair accept/); assert.notEqual(k.say('pair accept').decision, 'block'); assert.equal(k.agent('git push -q origin one').code, 0); assert.notEqual(k.agent('git push -q origin two').code, 0)
})
test('the reviewer is told when the tests did not run on the pushed version', c, () => { const k = online({ test: 'true' }); k.sh('git checkout -q -b side && echo "let s" > s.js && git add . && git commit -qm s && git checkout -q main'); k.say('x'); k.bash('git push -q origin side'); assert.match(fs.readFileSync(`${k.t}/last-prompt`, 'utf8'), /No tests were run/) })
test('a push from a sibling worktree is reviewed by itself too', c, () => { const k = online(); k.sh('git worktree add -q ../wt -b w && cd ../wt && echo "let w" > w.js && git add . && git commit -qm w'); k.say('x'); assert.match(k.bash('git -C ../wt push -q origin w').post, /now approved/); assert.equal(k.bash('git -C ../wt push -q origin w').code, 0) })
test('with two branches waiting, accept needs the name', c, () => {
  const k = online(); k.sh('for b in one two; do git checkout -q -b $b main && echo "K=$b" > .env.$b && git add . && git commit -qm $b; done; git checkout -q main'); k.say('x'); for (const b of ['one', 'two']) assert.match(k.bash(`git push -q origin ${b}`).post, /pair accept/)
  assert.match(k.say('pair accept').reason, /pair accept one, or pair accept two/); assert.notEqual(k.say('pair accept two').decision, 'block'); assert.equal(k.agent('git push -q origin two').code, 0); assert.notEqual(k.agent('git push -q origin one').code, 0)
})
test('a rejected push is not followed by "approved"', c, () => { const k = online({ test: 'true' }); k.sh('git checkout -q -b side && echo BUG > s.js && git add . && git commit -qm s && git checkout -q main'); k.say('x'); k.bash('git push -q origin side'); assert.equal(k.stop(), null) })
