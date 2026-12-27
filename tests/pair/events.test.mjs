import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { test } from 'node:test'
import { big, kit, fixtures } from './kit.mjs'
const c = { concurrency: true }
for (const host of ['claude', 'codex']) test(`${host} payloads drive the same gates`, c, () => {
  const k = kit(), f = fixtures(host, k), send = n => k.hook(f[n].hook_event_name, f[n], host)
  assert.equal(send('prompt'), null); assert.equal(send('smallEdit'), null)
  assert.match(k.reason(send('bigEdit')), /needs a plan/); assert.ok(fs.readFileSync(`${k.t}/last-prompt`, 'utf8').includes('build the export'))
  assert.deepEqual(k.calls(), [host === 'claude' ? 'codex draft' : 'claude draft'])
  assert.match(k.reason(send('shell')), /Skipping git hooks/)
  if (f.scheduled) assert.match(k.reason(send('scheduled')), /Only the user/)
  k.write('app.js', 'BUG\n'); assert.equal(send('stop').decision, 'block')
})
test('raw tool names and payload fields stay in normalize()', c, () => {
  const src = fs.readFileSync(new URL('../../pair/pair.mjs', import.meta.url), 'utf8'), a = src.indexOf('function normalize('), b = src.indexOf('\n}\n', a)
  assert.ok(a > 0); const rest = src.slice(0, a) + src.slice(b)
  for (const w of ['hook_event_name', 'AskUserQuestion', 'request_user_input', 'NotebookEdit', 'CronCreate', 'tool_input', 'tool_response', 'tool_name', 'background_tasks', 'file_path', 'old_string']) assert.ok(!rest.includes(w), w)
})
test('a payload that cannot be read is refused, not waved through', c, () => { const k = kit(), f = fixtures('claude', k); f.smallEdit.tool_input.file_path = ['app.js']; assert.match(k.reason(k.hook('PreToolUse', f.smallEdit)), /Controller error/) })
test('a file target counts whatever the tool is called', c, () => { const k = kit(); for (const tool_name of ['Edit', 'MultiEdit', null]) assert.match(k.reason(k.hook('PreToolUse', { tool_name, tool_input: { file_path: `${k.home}/config.json` } })), /belongs to the user/, String(tool_name)) })
test('the longer of two new texts is what counts', c, () => { const k = kit(); k.say('x'); assert.match(k.reason(k.pre('NotebookEdit', { notebook_path: `${k.repo}/n.ipynb`, new_string: '', new_source: big() })), /changed lines/) })
test('a tool name that is not text is refused; odd task lists change nothing', c, () => {
  const k = kit(), w = { PAIR_WORKER: '1' }
  for (const t of ['Bash', 'Monitor', 'apply_patch', 'Edit']) for (const e of [w, {}]) assert.match(k.reason(k.hook('PreToolUse', { tool_name: [t], tool_input: { command: 'pwd', file_path: `${k.home}/config.json` } }, 'claude', e)), /tool name is not text/)
  k.say('x'); assert.equal(k.hook('PreToolUse', { tool_name: 'Edit', background_tasks: 'none', tool_input: { file_path: `${k.repo}/app.js`, old_string: 'a', new_string: 'b' } }), null)
})
test('a tool call that is not valid JSON is refused', c, () => { const k = kit(), { env, PAIR } = k.raw; const r = spawnSync(process.execPath, [PAIR, 'hook', 'claude'], { env, input: '{"hook_event_name":"PreToolUse","tool_name":"Bash"', encoding: 'utf8' }); assert.match(r.stdout, /"deny"/) })
