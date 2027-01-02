// Guards two rules that are text only: what starts the interview, and that saved preferences are checked one by one.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const read = file => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')

test('small changes are just done, and only new or big work starts the interview', () => {
  const start = read('hooks/lib/session-start.txt'), grill = read('skills/flow/grill/SKILL.md').split('---')[1]
  assert.match(start, /\*\*Something new, or a change big enough to agree on first:\*\* start with the `grill` skill/)
  assert.match(start, /\*\*A small, clear change, or a question:\*\* just do it/)
  assert.doesNotMatch(start, /change in how it behaves/)
  assert.match(grill, /big enough to agree on first/)
  assert.match(grill, /Small, clear changes are just done/)
})

test('a preferences file with other settings in it does not skip the three questions', () => {
  const grill = read('skills/flow/grill/SKILL.md'), step = grill.slice(grill.indexOf('### 3. Load'), grill.indexOf('### 4.'))
  for (const key of ['autoCommit', 'autoPush', 'commitDesignDocs']) assert.ok(step.includes(`\`${key}\``), key)
  assert.match(step, /If any is missing, ask once for the missing ones/)
  assert.doesNotMatch(step, /If it (does not )?exists?,/)
})
