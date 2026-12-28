// The place a push goes to decides what has to be tested, not another branch there that already has the work.
import test from 'node:test'
import assert from 'node:assert/strict'
import { kit } from './kit.mjs'
test('work that is already on a preview branch is still tested before it goes to main', () => {
  const k = kit({ test: 'test ! -f broken' }); k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main'); k.say('x')
  k.sh('touch broken && git add . && git commit -qm x'); assert.equal(k.user('git push -q origin main:preview').code, 0)
  assert.notEqual(k.agent('git push -q origin main').code, 0); assert.match(k.bash('git push -q origin main').post, /Tests failed/)
})
