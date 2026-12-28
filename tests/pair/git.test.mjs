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
  assert.equal(k.stop(), null); assert.match(k.bash('git push -q origin one').post, /Nothing changed/); assert.match(k.bash('git push -q origin one').post, /Accept the risk/); assert.notEqual(k.say('pair accept').decision, 'block'); assert.equal(k.agent('git push -q origin one').code, 0); assert.notEqual(k.agent('git push -q origin two').code, 0)
})
test('the tests run on the pushed version, wherever it is', c, () => { const k = online({ test: 'test ! -f bad.js' }), side = f => k.sh(`git checkout -q -b ${f} main && echo 1 > ${f}.js && git add . && git commit -qm s && git checkout -q main`); side('good'); side('bad'); k.say('x'); assert.match(k.bash('git push -q origin good').post, /now approved/); assert.match(k.bash('git push -q origin bad').post, /Tests failed/) })
test('a push from a sibling worktree is reviewed by itself too', c, () => { const k = online(); k.sh('git worktree add -q ../wt -b w && cd ../wt && echo "let w" > w.js && git add . && git commit -qm w'); k.say('x'); assert.match(k.bash('git -C ../wt push -q origin w').post, /now approved/); assert.equal(k.bash('git -C ../wt push -q origin w').code, 0) })
test('with two branches waiting, accept needs the name', c, () => {
  const k = online(); k.sh('for b in one two; do git checkout -q -b $b main && echo "K=$b" > .env.$b && git add . && git commit -qm $b; done; git checkout -q main'); k.say('x'); for (const b of ['one', 'two']) assert.match(k.bash(`git push -q origin ${b}`).post, /pair accept/)
  assert.match(k.say('pair accept').reason, /pair accept one, or pair accept two/); assert.notEqual(k.say('pair accept two').decision, 'block'); assert.equal(k.agent('git push -q origin two').code, 0); assert.notEqual(k.agent('git push -q origin one').code, 0)
})
test('a rejected push is not followed by "approved"', c, () => { const k = online({ test: 'true' }); k.sh('git checkout -q -b side && echo BUG > s.js && git add . && git commit -qm s && git checkout -q main'); k.say('x'); k.bash('git push -q origin side'); assert.equal(k.stop(), null) })

test('a push from the parent folder is reviewed by itself', c, () => { for (const cmd of ['git -C repo push -q origin main', 'cd repo && git push -q origin main']) { const k = online(), at = { cwd: k.t }; k.write('app.js', 'let a = 2\n'); k.sh('git commit -qam x'); k.hook('PreToolUse', { ...at, tool_name: 'Bash', tool_input: { command: cmd } }); const r = k.agent(cmd, k.t); assert.notEqual(r.code, 0); assert.match(k.hook('PostToolUseFailure', { ...at, tool_name: 'Bash', tool_input: { command: cmd }, tool_response: r.out }).hookSpecificOutput.additionalContext, /now approved/); assert.equal(k.agent(cmd, k.t).code, 0) } })
test('a word in a command does not bring a repo in', c, () => { const k = kit(); k.hook('PreToolUse', { cwd: k.t, tool_name: 'Bash', tool_input: { command: 'echo repo' } }); assert.ok(!fs.existsSync(`${k.home}/sessions/s1.json`)) })
test('a secret file added and removed before the push waits for the user', c, () => {
  const k = online(); k.sh('echo KEY=1 > .env.production && git add . && git commit -qm a && git rm -q .env.production && git commit -qm b'); k.say('x'); const r = k.bash(push); assert.notEqual(r.code, 0); assert.match(r.post, /\.env\.production/); assert.deepEqual(k.calls(), []); assert.notEqual(k.agent(push).code, 0); k.say('pair accept'); assert.equal(k.agent(push).code, 0)
})
test('a secret file renamed to an ordinary name stays out of both inputs', c, () => {
  const seen = k => fs.readFileSync(`${k.t}/last-prompt`, 'utf8') + fs.readFileSync(`${k.t}/last-files`, 'utf8')
  const k = online(); k.sh('echo HUSH=1 > .env.production && git add . && git commit -qm a && git mv .env.production settings.txt && git commit -qm b'); work(k); k.stop(); assert.ok(!seen(k).includes('HUSH')); assert.match(k.bash(`git commit -qam c && ${push}`).post, /settings\.txt/); assert.ok(!seen(k).includes('HUSH')); k.stop(); k.say('pair accept'); assert.equal(k.agent(push).code, 0)
  const q = online(); q.sh('echo HUSH=1 > .env.production && git add . && git commit -qm a && git push -q origin main'); q.say('x'); q.bash('git mv .env.production settings.txt'); q.edit('app.js', 'let a = 2\n'); q.stop(); assert.ok(!seen(q).includes('HUSH'))
})
test('an accepted secret is not asked about again', c, () => { const k = online(); k.say('x'); k.write('.env.production', 'KEY=1\n'); k.stop(); k.stop(); k.say('pair accept'); k.bash('git add . && git commit -qm s'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/); k.agent('git commit -qam y'); const r = k.bash(push); assert.ok(r.code === 0 || /now approved/.test(r.post), r.post) })
test('installing never overwrites a saved hook', c, () => { const k = online(), h = `${k.repo}/.git/hooks/pre-push`; fs.writeFileSync(h, 'theirs'); fs.writeFileSync(`${h}.before-pair`, 'mine'); const r = k.pair('enroll', k.repo); assert.notEqual(r.code, 0); assert.equal(fs.readFileSync(h, 'utf8'), 'theirs'); assert.equal(fs.readFileSync(`${h}.before-pair`, 'utf8'), 'mine') })
test('approved code is held when the commit misses a file the tests need', c, () => { const k = online({ test: 'test ! -f n.js || test -f data.md' }); k.say('x'); k.edit('n.js', 'let n\n'); k.write('data.md', 'x\n'); assert.match(k.stop().systemMessage, /APPROVED/); k.agent('git add n.js && git commit -qm n'); assert.match(k.bash(push).post, /Tests failed/); k.bash('git add . && git commit -qm d'); const n = k.calls().length; assert.match(k.bash(push).post || 'now approved', /now approved/); assert.equal(k.agent(push).code, 0); assert.equal(k.calls().length, n) })
test('an ignored local file does not stand in for one the version misses', c, () => {
  const k = online({ test: 'test ! -f s.js || sh helper.sh' }); k.sh('git checkout -q -b side && echo "let s" > s.js && echo "exit 1" > helper.sh && git add . && git commit -qm s && git checkout -q -b bare main && echo "let s" > s.js && git add . && git commit -qm b && git checkout -q main && echo helper.sh > .gitignore && git add . && git commit -qm i && echo "exit 0" > helper.sh')
  k.say('x'); for (const b of ['side', 'bare']) assert.match(k.bash(`git push -q origin ${b}`).post, /Tests failed/)
})
test('what the old address of a remote had says nothing about the new one', c, () => {
  const k = online(); k.sh('echo KEY=1 > .env.production && git add . && git commit -qm a && git rm -q .env.production && git commit -qm b && git push -q origin main && git init -q --bare ../new.git'); k.say('x'); assert.equal(k.agent('git push -q origin main:refs/heads/copy').code, 0)
  k.sh('git remote set-url origin ../new.git'); assert.match(k.bash(push).post, /\.env\.production/); assert.notEqual(k.agent(push).code, 0); k.say('pair accept'); assert.equal(k.agent(push).code, 0)
})
test('a change in documents alone still has to pass the tests', c, () => {
  const k = online({ test: 'test -f data.md' }); k.write('data.md', 'x\n'); k.user('git add . && git commit -qm d && git push -q origin main'); k.say('x'); k.sh('git rm -q data.md && git commit -qm gone'); const r = k.bash(push); assert.notEqual(r.code, 0); assert.match(r.post, /Tests failed/)
  k.write('data.md', 'y\n'); k.sh('git add . && git commit -qm back'); assert.match(k.bash(push).post, /now approved/); assert.equal(k.bash(push).code, 0); assert.deepEqual(k.calls(), [])
})
test('a branch of the destination that was never fetched does not break the push', c, () => {
  const k = online(); k.sh('git clone -q ../o.git ../b && cd ../b && git config user.name t && git config user.email t@t && git checkout -q -b theirs && echo 1 > t.md && git add . && git commit -qm t && git push -q origin theirs'); k.sh('echo KEY=1 > .env.production && git add . && git commit -qm a && git rm -q .env.production && git commit -qm b'); k.say('x'); assert.match(k.bash('git push -q origin main:refs/heads/new').post, /\.env\.production/)
})
test('a secret that was never committed waits for the user under any name, from any worktree', c, () => {
  const k = online(); k.write('.gitignore', '.env\n'); k.user('git add . && git commit -qm i && git push -q origin main && git worktree add -q ../wt -b w'); k.write('.env', 'KEY=1\n'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.sh('mv .env ../wt/notes.md && git -C ../wt add . && git -C ../wt commit -qm n')
  const cmd = 'git -C ../wt push -q origin w'; assert.match(k.bash(cmd).post, /notes\.md/); assert.notEqual(k.agent(cmd).code, 0); assert.notEqual(k.say('pair accept').decision, 'block'); assert.equal(k.agent(cmd).code, 0)
})
test('a settings file copied from its example asks nothing', c, () => { const k = online(); k.write('.gitignore', '.env\n'); k.say('x'); k.plan(k.edit('.env.example', 'KEY=\n').denied); k.edit('.env.example', 'KEY=\n'); k.bash('cp .env.example .env'); assert.match(k.stop().systemMessage, /APPROVED/); k.bash('git add . && git commit -qm e'); assert.equal(k.bash(push).code, 0) })
test('a new address gets the tests and the review of a new destination', c, () => {
  const k = online(); k.sh('echo BUG > app.js && git commit -qam b'); k.user('git push -q origin main'); k.sh('git init -q --bare -b main ../new.git && git remote set-url origin ../new.git'); k.say('x'); assert.match(k.bash('git push -q origin main').post, /found problems/)
  const q = online({ test: 'test -f data.md' }); q.sh('git init -q --bare ../new.git && git remote set-url origin ../new.git'); q.say('x'); assert.match(q.bash('git push -q origin main').post, /Tests failed/)
})
test('a new branch is compared with what the remote has now, also when others pushed since', c, () => {
  const k = online(); k.sh('git -C ../o.git symbolic-ref HEAD refs/heads/main; echo BUG > old.js && git add . && git commit -qm old'); k.user('git push -q origin main'); k.sh('git clone -q ../o.git ../b && cd ../b && git config user.name t && git config user.email t@t && echo 1 > t.js && git add . && git commit -qm t && git push -q origin main')
  k.say('x'); k.sh('git checkout -q -b feat && echo "let f" > f.js && git add . && git commit -qm f'); const r = k.bash('git push -q origin feat'); assert.match(r.post, /now approved/); assert.ok(!fs.readFileSync(`${k.t}/last-prompt`, 'utf8').includes('old.js')); assert.equal(k.bash('git push -q origin feat').code, 0); assert.notEqual(k.sh('git cat-file -e $(git --git-dir=../o.git rev-parse main)').code, 0)
})
