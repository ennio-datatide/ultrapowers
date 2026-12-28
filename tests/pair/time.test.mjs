import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { kit } from './kit.mjs'
const c = { concurrency: true }
const push = k => { const r = k.bash('git push -q origin main'); return r.post || r.denied || r.asked || '' }, there = k => k.sh('git rev-parse main').out === k.sh('git -C ../o.git rev-parse main').out
const slowly = k => { const f = `${k.home}/config.json`; fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f)), hookTime: 6 })) }
const big = () => { const k = kit(); k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main'); k.say('x'); k.bash('echo "// 2" > a.test.js && git add . && git commit -qm 2'); slowly(k); fs.writeFileSync(`${k.t}/slow`, ''); return k }
test('a reading that runs out of time is not an approval, and goes on where it was', c, () => {
  const k = big(), said = push(k); assert.match(said, /not finished/); assert.match(said, /same push again/); assert.ok(!/now approved/.test(said), said)
  assert.equal(k.calls().length, 1); assert.ok(!there(k)) // no second reader starts from nothing
  fs.rmSync(`${k.t}/slow`); push(k); assert.match(k.calls()[1], /^codex review resumed fake/); push(k); assert.ok(there(k)); assert.equal(k.calls().length, 2)
})
test('changed code is read anew, and a reading that never ends does not let the work out', c, () => {
  const k = big(); push(k); k.sh('echo "// 3" > a.test.js && git commit -qam 3'); push(k); assert.equal(k.calls()[1], 'codex review')
  let said; for (let i = 0; i < 4; i++) said = push(k); assert.ok(!there(k)); assert.match(said, /too big to check in one go/); assert.match(said, /smaller parts/)
})
test('what the user asked meanwhile is read too, and files made between turns stay the user\'s', c, () => {
  const k = big(); push(k); k.say('and keep it free'); fs.rmSync(`${k.t}/slow`); push(k); assert.equal(k.calls()[1], 'codex review'); assert.match(fs.readFileSync(`${k.t}/last-prompt`, 'utf8'), /and keep it free/)
  const n = kit(); n.say('x'); n.edit('a.js', 'let b = 2\n'); slowly(n); fs.writeFileSync(`${n.t}/slow`, ''); let r; for (let i = 0; i < 4; i++) r = n.stop(); assert.match(r.systemMessage, /too big/)
  n.write('private.js', 'let mine = 1\n'); fs.rmSync(`${n.t}/slow`); n.say('go on'); n.edit('a.js', 'let b = 3\n'); n.stop(); assert.ok(!fs.readFileSync(`${n.t}/last-prompt`, 'utf8').includes('let mine')); assert.ok(!fs.readFileSync(`${n.t}/last-files`, 'utf8').includes('let mine'))
})
test('trying again by a push goes on with the reading the end of a turn began', c, () => {
  const k = big(); assert.match(k.stop().reason, /not finished/); push(k); assert.match(k.calls()[1], /^codex review resumed fake/); k.stop(); assert.match(k.calls()[2], /resumed fake/)
})
test('a reader that was started by a launcher cannot keep the hook waiting', c, () => {
  const k = big(); fs.rmSync(`${k.t}/slow`); fs.writeFileSync(`${k.t}/launcher`, ''); const t = Date.now(); assert.match(push(k), /not finished/); assert.ok(Date.now() - t < 11000, `${Date.now() - t} ms`)
})
test('after four tries the user is told in plain words, without a command', c, () => {
  const k = big(); let r; for (let i = 0; i < 4; i++) r = k.stop(); assert.match(r.systemMessage, /too big/); assert.match(r.systemMessage, /smaller parts/); assert.ok(!/git push/.test(r.systemMessage))
})
test('a new full reading does not go on with an unfinished one', c, () => {
  const k = big(); push(k); fs.rmSync(`${k.t}/slow`); k.say('pair reread'); k.stop(); assert.equal(k.calls()[1], 'codex review')
})
test('after four tries nothing goes out in parts unless the user says so', c, () => {
  const k = big(); let m; for (let i = 0; i < 4; i++) m = k.bash('git push -q --dry-run origin main').post; assert.match(m, /too big/); assert.match(m, /question menu/); assert.match(m, /only after their yes/); assert.ok(!/git push/.test(m), m)
})
