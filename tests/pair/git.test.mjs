import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { kit } from './kit.mjs'
const c = { concurrency: true }
const approved = k => { k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/) }
test('git itself refuses an unapproved commit', c, () => { const k = kit(); k.say('x'); k.write('app.js', 'BUG\n'); const r = k.agent('git commit -qam x'); assert.equal(r.code, 1); assert.match(r.out, /not approved/) })
test('approved change commits; a stowaway file or a late edit does not', c, () => {
  const k = kit(); k.write('user.js', 'wip\n'); approved(k); assert.match(k.agent('git add -A && git commit -qm x').out, /user\.js/)
  k.agent('git reset -q'); k.write('app.js', 'let a = 9\n'); assert.match(k.agent('git add app.js && git commit -qm x').out, /not approved/)
  k.write('app.js', 'let a = 2\n'); assert.equal(k.agent('git add app.js && git commit -qm x').code, 0)
})
test('mode changes and deletions count', c, () => { const k = kit(); approved(k); k.agent('chmod +x app.js'); assert.match(k.agent('git add app.js && git commit -qm x').out, /not approved/); k.agent('chmod -x app.js && git add app.js && git rm -q user.js'); assert.match(k.agent('git commit -qm x').out, /user\.js/) })
test('files the user also edited need "pair include"', c, () => { const k = kit(); k.write('app.js', 'let a = 0 // mine\n'); approved(k); assert.match(k.agent('git add app.js && git commit -qm x').out, /pair include/); k.say('pair include'); assert.equal(k.agent('git add app.js && git commit -qm x').code, 0) })
test('the user\'s own terminal is free', c, () => { const k = kit(); k.write('app.js', 'BUG\n'); assert.equal(k.user('git commit -qam mine').code, 0) })
test('skipping hooks is refused, and push catches what slipped by', c, () => {
  const k = kit(); k.sh(`git init -q --bare ${k.t}/o.git && git remote add origin ${k.t}/o.git && git push -q origin main`); k.say('x')
  assert.match(k.bash('git commit --no-verify -am x').denied, /not allowed/); k.write('app.js', 'BUG\n'); assert.equal(k.agent('git commit -qnam sneaky').code, 0)
  const r = k.agent('git push -q origin main'); assert.notEqual(r.code, 0); assert.match(r.out, /unreviewed/)
})
test('approved commit pushes', c, () => { const k = kit(); k.sh(`git init -q --bare ${k.t}/o.git && git remote add origin ${k.t}/o.git`); approved(k); assert.equal(k.agent('git commit -qam x && git push -q origin main').code, 0) })
test('worktrees are covered and keep separate state', c, () => { const k = kit(); k.sh('git worktree add -q ../wt -b w'); assert.match(k.agent('echo BUG > app.js && git commit -qam x', `${k.t}/wt`).out, /not approved/); approved(k) })
test('only the user can switch it off', c, () => {
  const k = kit(); k.say('x'); assert.ok(k.bash('node pair.mjs unenroll .').denied); assert.ok(k.bash('echo hi > ~/.ultrapowers/pair/config.json').denied); assert.ok(k.reason(k.pre('CronCreate', { prompt: 'pair off' })))
  assert.ok(k.edit(`${k.home}/config.json`, '{}').denied); k.say('pair off'); k.edit('app.js', 'BUG\n'); assert.match(k.stop().systemMessage, /OFF/); assert.equal(k.agent('git commit -qam x').code, 0)
  k.say('go on'); k.edit('app.js', 'BUG 2\n'); assert.equal(k.stop().decision, 'block')
})
test('repos not enrolled are untouched', c, () => { const k = kit(); assert.equal(k.hook('PreToolUse', { cwd: '/tmp', tool_name: 'Bash', tool_input: { command: 'ls' } }), null) })
test('the user committing approved work does not trap the next change', c, () => { const k = kit(); approved(k); k.user('git commit -qam mine'); k.edit('user.js', 'let u = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.equal(k.agent('git add user.js && git commit -qm x').code, 0) })
test('first commit of a new repo works', c, () => { const k = kit(); k.sh('git update-ref -d HEAD && git rm -rq --cached . && rm -f app.js user.js'); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/); const r = k.agent('git add app.js && git commit -qm first'); assert.equal(r.code, 0, r.out) })
test('a docs commit keeps the pending approval', c, () => { const k = kit(); approved(k); k.write('N.md', 'n'); assert.equal(k.agent('git add N.md && git commit -qm docs').code, 0); assert.equal(k.agent('git add app.js && git commit -qm code').code, 0) })
test('amending only the message keeps the approval', c, () => { const k = kit(); k.sh(`git init -q --bare ${k.t}/o.git && git remote add origin ${k.t}/o.git && git push -q origin main`); approved(k); k.agent('git commit -qam x && git commit -q --amend -m better'); const r = k.agent('git push -q origin main'); assert.equal(r.code, 0, r.out) })
test('removal keeps newer hooks and survives a deleted repo', c, () => { const k = kit(); const h = `${k.repo}/.git/hooks/pre-commit`; fs.writeFileSync(`${h}.before-pair`, 'old'); fs.writeFileSync(h, 'newer'); assert.equal(k.pair('unenroll', k.repo).code, 0); assert.equal(fs.readFileSync(h, 'utf8'), 'newer'); const g = kit(); fs.rmSync(g.repo, { recursive: true }); assert.equal(g.pair('unenroll', g.repo).code, 0); assert.equal(JSON.parse(fs.readFileSync(`${g.home}/config.json`)).repos.length, 0) })
test('a docs-only first commit can be pushed', c, () => { const k = kit(); k.sh(`git init -q --bare ${k.t}/o.git && git remote add origin ${k.t}/o.git && git update-ref -d HEAD && git rm -rq --cached . && rm -f app.js user.js`); k.write('N.md', 'n'); const r = k.agent('git add N.md && git commit -qm d && git push -q origin main'); assert.equal(r.code, 0, r.out) })
test('a heredoc commit message works on a small approved change', c, () => { const k = kit(); approved(k); const r = k.bash(`git add app.js && git commit -qm "$(cat <<'X'\nsmall fix\n\nCo-Authored-By: x\nX\n)"`); assert.equal(r.code, 0, r.out || r.denied) })
test('overrides end when the user commits', c, () => { const k = kit(); k.say('x'); k.say('pair off'); k.edit('app.js', 'let a = 2\n'); k.user('git commit -qam mine'); k.say('y'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block') })
