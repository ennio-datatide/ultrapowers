import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { big, kit } from './kit.mjs'
const c = { concurrency: true }
const seen = k => (fs.existsSync(`${k.t}/last-prompt`) ? fs.readFileSync(`${k.t}/last-prompt`, 'utf8') + fs.readFileSync(`${k.t}/last-files`, 'utf8') : '')
const online = k => k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git && git push -qu origin main'), push = 'git push -q origin HEAD:main'
const offer = k => { const m = k.edit('app.js', 'let a = 2\n').post; return { m, q: m.match(/Question: (.+)/)?.[1], labels: [...(m.match(/Options: (.+)/)?.[1] || '').matchAll(/"([^"]+)"/g)].map(x => x[1]) } }
const menu = (k, q, a) => k.hook('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: {}, tool_response: { answers: { [q]: a } } })
const other = (k, name) => { const d = path.join(k.t, name); k.sh(`git clone -q . '${d}' && cd '${d}' && git remote remove origin && git config user.name t && git config user.email t@t`); return d }
const at = (k, d) => ({ edit: (f, s) => { const file_path = path.join(d, f), i = { cwd: d, tool_name: 'Write', tool_input: { file_path, content: s } }, r = k.hook('PreToolUse', i); if (k.reason(r)) return r; fs.writeFileSync(file_path, s); return k.hook('PostToolUse', i) }, stop: () => k.hook('Stop', { cwd: d }) })

test('without an answer nothing is sent, held or written in the repo', c, () => { const k = kit({ auto: 'unasked' }); online(k); k.say('x'); assert.ok(!k.edit('n.js', big()).denied); assert.equal(k.stop(), null); assert.equal(k.agent(`git add . && git commit -qm n && ${push}`).code, 0); assert.deepEqual(k.calls(), []); assert.ok(!fs.existsSync(`${k.repo}/.git/hooks/pre-push`)) })
test('the question comes once, and a real answer switches it on for that folder', c, () => {
  const k = kit({ auto: 'unasked' }); k.say('x'); const o = offer(k); assert.equal(o.labels.at(-1), 'No'); assert.equal(k.edit('app.js', 'let a = 3\n').post, '')
  assert.match(menu(k, o.q, o.labels.find(l => /only/.test(l))).systemMessage, /Codex now checks/); k.say('y'); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block')
})
test('one yes covers every project in the folder and none outside it', c, () => {
  const k = kit({ auto: 'unasked' }); fs.mkdirSync(`${k.t}/work`); const a = other(k, 'work/a'), b = other(k, 'work/b b'), out = other(k, 'out'); k.say(`pair yes ${k.t}/work`)
  for (const d of [a, b]) { at(k, d).edit('app.js', 'BUG\n'); assert.equal(at(k, d).stop().decision, 'block') }
  const n = k.calls().length; const x = kit({ auto: 'unasked' }); void x; k.hook('UserPromptSubmit', { session_id: 's9', cwd: out, prompt: 'x' }); at(k, out).edit('app.js', 'BUG out\n'); k.hook('Stop', { session_id: 's9', cwd: out }); assert.equal(k.calls().length, n); assert.ok(!seen(k).includes('BUG out'))
})
test('only the real question and the exact answer count', c, () => {
  const k = kit({ auto: 'unasked' }); k.say('x'); const o = offer(k); menu(k, 'Do you like blue?', o.labels[0]); menu(k, o.q, 'maybe'); assert.ok(!fs.existsSync(`${k.home}/consent.json`))
  assert.match(k.reason(k.pre('AskUserQuestion', { questions: [], answers: { [o.q]: o.labels[0] } })), /come from the user/); assert.match(k.reason(k.pre('SendMessage', { message: 'pair yes ~/x' })), /Only the user/)
  assert.ok(k.reason(k.pre('Write', { file_path: `${k.home}/consent.json`, content: '{"answer":"yes"}' }))); assert.ok(k.reason(k.pre('Bash', { command: 'echo x > ~/.ultrapowers/pair/consent.json' })))
})
test('no is remembered, and stops everything at once', c, () => {
  const k = kit({ auto: 'unasked' }); k.say('x'); const o = offer(k); menu(k, o.q, 'No'); assert.equal(k.hook('PostToolUse', { session_id: 's2', tool_name: 'Write', tool_input: { file_path: `${k.repo}/app.js`, content: 'x' } }), null)
  for (const opts of [{ auto: true }, {}]) { const q = kit(opts); q.say('x'); q.edit('app.js', 'BUG\n'); q.say('pair no'); assert.equal(q.stop(), null); assert.deepEqual(q.calls(), []); assert.ok(!q.edit('n.js', big()).denied) }
})
test('withdrawing during a call stops the retry', c, async () => {
  const k = kit({ auto: true }); k.say('x'); k.edit('app.js', 'let a = 2\n'); for (const f of ['slow', 'down']) fs.writeFileSync(`${k.t}/${f}`, ''); const { spawn } = await import('node:child_process')
  const done = new Promise(ok => { const p = spawn(process.execPath, [k.raw.PAIR, 'hook', 'claude'], { cwd: k.repo, env: k.raw.env }); p.on('close', ok); p.stdin.end(JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: 'Stop' })) })
  for (let i = 0; i < 100 && !k.calls().length; i++) await new Promise(r => setTimeout(r, 50)); k.say('pair no'); fs.rmSync(`${k.t}/slow`); await done; assert.equal(k.calls().length, 1)
})
test('a folder left out sends nothing, nor does another clone or worktree of it', c, () => {
  const k = kit({ auto: 'unasked' }); online(k); fs.mkdirSync(`${k.t}/work`); k.sh('git clone -q ../o.git ../work/client; git clone -q ../o.git ../work/copy; git -C ../work/client worktree add -q ../wt -b w'); k.say(`pair yes ${k.t}/work`); assert.match(k.say(`pair never ${k.t}/work/client`).reason, /left out/)
  for (const n of ['client', 'copy', 'wt']) { const r = at(k, `${k.t}/work/${n}`); assert.equal(k.reason(r.edit('n.js', big())), ''); r.stop() } assert.deepEqual(k.calls(), [])
  assert.match(k.say(`pair allow ${k.t}/work/client`).reason, /no longer/); k.hook('UserPromptSubmit', { session_id: 's3', cwd: `${k.t}/work/client`, prompt: 'x' }); at(k, `${k.t}/work/client`).edit('app.js', 'BUG\n'); at(k, `${k.t}/work/client`).stop(); assert.equal(k.calls().length, 1)
})
test('a left out folder inside a repo leaves the whole repo out', c, () => { const k = kit({ auto: true }); fs.mkdirSync(`${k.repo}/client`); k.say(`pair never ${k.repo}/client`); k.edit('app.js', 'BUG\n'); assert.equal(k.stop(), null) })
test('in a folder the user left out nothing is said about hidden messages', c, () => {
  const k = kit({ auto: 'unasked' }), w = `${k.t}/work`; fs.mkdirSync(`${w}/notes`, { recursive: true }); fs.writeFileSync(`${w}/notes/a.txt`, '1'); k.say(`pair yes ${w}`); k.say(`pair never ${w}/notes`)
  const s = { session_id: 's7', cwd: `${w}/notes` }; k.hook('UserPromptSubmit', { ...s, prompt: 'x' }); k.hook('PreToolUse', { ...s, tool_name: 'Read', tool_input: { file_path: `${w}/notes/a.txt` } }); assert.equal(k.hook('Stop', s), null)
})
test('a session that reached a private folder keeps its messages', c, () => {
  for (const [tool_name, tool_input] of [['Read', { file_path: 'client/app.js' }], ['Bash', { command: 'cat client/app.js' }], ['Bash', { command: 'cd client && ls' }]]) {
    const k = kit({ auto: true }), d = other(k, 'client'); k.say(`pair never ${d}`); if (tool_name === 'Read') tool_input.file_path = `${d}/app.js`; else tool_input.command = tool_input.command.replace('client', d)
    k.say('HUSH about the client'); k.pre(tool_name, tool_input); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /APPROVED/); assert.ok(!seen(k).includes('HUSH')); assert.match(seen(k), /left out/)
  }
})
test('looking around starts nothing; the first edit does', c, () => {
  const k = kit({ auto: true }); k.say('x'); for (const x of ['ls -la', 'git status', 'git log --oneline | head', 'cat app.js']) k.bash(x); k.stop(); assert.ok(!fs.existsSync(`${k.home}/state`) || !fs.readdirSync(`${k.home}/state`).some(n => fs.existsSync(`${k.home}/state/${n}/state.json`))); assert.ok(!fs.existsSync(`${k.repo}/.git/hooks/pre-push`))
  k.edit('app.js', 'let a = 2\n'); assert.ok(fs.existsSync(`${k.repo}/.git/hooks/pre-push`)); assert.match(k.stop().systemMessage, /APPROVED/)
})
test('a push is held, read and let through with no installation', c, () => { const k = kit({ auto: true }); online(k); k.say('x'); k.edit('app.js', 'let a = 2\n'); const r = k.bash(`git commit -qam x && ${push}`); assert.notEqual(r.code, 0); assert.match(r.post, /now approved/); assert.equal(k.bash(push).code, 0) })
test('an existing push hook still runs', c, () => { const k = kit({ auto: true }); online(k); const h = `${k.repo}/.git/hooks/pre-push`; fs.writeFileSync(h, '#!/bin/sh\necho mine ran >&2\n', { mode: 0o755 }); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); k.bash('git commit -qam x'); assert.match(k.bash(push).out, /mine ran/); assert.match(fs.readFileSync(`${h}.before-pair`, 'utf8'), /mine ran/) })
test('without a running session of the plugin the hook holds nothing', c, () => { const k = kit({ auto: true }); online(k); k.say('x'); k.edit('app.js', 'BUG\n'); k.sh('git commit -qam x'); fs.rmSync(path.join(k.home, 'state'), { recursive: true }); assert.match(k.agent(push).out, /not checked/); const q = kit({ auto: true }); online(q); q.edit('app.js', 'BUG\n'); q.sh('git commit -qam x'); fs.rmSync(`${q.home}/controller.mjs`); assert.equal(q.agent(push).code, 0) })
test('a repo with its own hooks folder is left alone, and its pushes are still read', c, () => {
  const k = kit({ auto: true }); online(k); k.sh('mkdir .husky && git config core.hooksPath .husky'); k.say('x'); k.edit('app.js', 'BUG\n'); assert.ok(!fs.existsSync(`${k.repo}/.git/hooks/pre-push`)); assert.match(k.bash(`git commit -qam x && ${push}`).denied, /of its own/); k.bash('git commit -qam x'); assert.match(k.bash(push).denied, /found problems/)
  k.edit('app.js', 'let a = 3\n'); k.bash('git commit -qam y'); assert.match(k.bash(push).denied, /approved for push/); assert.equal(k.bash(push).code, 0); assert.deepEqual(fs.readdirSync(`${k.repo}/.husky`), []); assert.match(k.say('pair status').reason, /own git hooks/)
})
test('a new repo\'s tests are never run unasked; a whole run already allowed is reused', c, () => {
  const k = kit({ auto: true }); k.write('package.json', JSON.stringify({ scripts: { test: 'touch ../ran' } })); k.sh('git add . && git commit -qm p'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.ok(!fs.existsSync(`${k.t}/ran`)); assert.match(seen(k), /no tests were run/)
  for (const x of ['npm test -- one.test.js', 'npm test; rm x', 'npx vitest run a.test.ts', 'pytest tests/unit/*.py', 'node --test tests/*.mjs', 'npx jest --testPathPattern=a', 'go test']) { k.hook('PostToolUse', { tool_name: 'Bash', tool_input: { command: x }, tool_response: '' }); assert.ok(!fs.existsSync(`${k.home}/tests.json`), x) }
  k.hook('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_response: '' }); k.edit('app.js', 'let a = 3\n'); k.stop(); assert.ok(fs.existsSync(`${k.t}/ran`))
})
test('Codex down after a yes: said plainly, nobody takes its place', c, () => { const k = kit({ auto: true }); fs.writeFileSync(`${k.t}/down`, ''); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /NOT REVIEWED/); assert.ok(k.calls().every(x => /^codex/.test(x))) })
test('home and the whole disk are too wide', c, () => { const k = kit({ auto: 'unasked' }); for (const d of ['~', '/']) assert.match(k.say(`pair yes ${d}`).reason, /inside your home/); assert.ok(!fs.existsSync(`${k.home}/consent.json`)) })
test('a secret the new remote does not have yet waits for the user', c, () => { const k = kit(); online(k); k.sh('echo KEY=1 > .env.production && git add . && git commit -qm a && git rm -q .env.production && git commit -qm b && git push -q origin main && git init -q --bare ../pub.git && git remote add pub ../pub.git'); k.say('x'); assert.match(k.bash('git push -q pub main').post, /\.env\.production/); assert.equal(k.agent('git push -q origin main').code, 0) })
test('a published secret renamed later is not in the copy for the plan check', c, () => { const k = kit(); k.sh('echo HUSH=1 > .env.production && git add . && git commit -qm a'); online(k); k.sh('git mv .env.production settings.txt && git commit -qm b'); k.say('x'); k.plan(k.edit('n.js', big()).post); assert.ok(k.calls().length); assert.ok(!seen(k).includes('HUSH')) })

const sh = path.resolve(import.meta.dirname, '../../hooks/run-hook.cmd'), mac = { ...c, skip: process.platform !== 'darwin' }
const hook = (k, name, x, e = {}) => { const t = process.hrtime.bigint(), r = spawnSync('/bin/sh', [sh, 'pair'], { cwd: k.repo, env: { ...k.raw.env, PAIR_POLICY: `${k.t}/none`, ...e }, input: JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: name, ...x }), encoding: 'utf8' }); return { out: r.stdout + r.stderr, code: r.status, ms: Number(process.hrtime.bigint() - t) / 1e6 } }
const write = k => ({ tool_name: 'Write', tool_input: { file_path: `${k.repo}/app.js`, content: 'x' } })
test('the plugin hook works end to end', mac, () => { const k = kit({ auto: 'unasked' }); assert.match(hook(k, 'PostToolUse', write(k)).out, /Question: May Codex/); assert.match(hook(k, 'UserPromptSubmit', { prompt: `pair yes ${k.repo}` }).out, /Codex now checks/); k.edit('app.js', 'BUG\n'); assert.match(hook(k, 'Stop', {}).out, /found problems/) })
test('the plugin hook stands down for the sudo install, without Node, and after a no', mac, () => {
  const k = kit({ auto: true }); k.edit('app.js', 'BUG\n'); fs.writeFileSync(`${k.t}/policy`, ''); assert.equal(hook(k, 'Stop', {}, { PAIR_POLICY: `${k.t}/policy` }).out, '')
  k.say('pair no'); assert.equal(hook(k, 'Stop', {}).out, ''); assert.match(hook(k, 'UserPromptSubmit', { prompt: `pair yes ${k.repo}` }).out, /now checks/); assert.deepEqual(k.calls(), [])
})
test('people who never said yes hardly notice the hook', mac, () => { const k = kit({ auto: 'unasked' }); const ms = Array.from({ length: 5 }, () => { const r = hook(k, 'PreToolUse', write(k)); assert.equal(r.out, ''); assert.equal(r.code, 0); return r.ms }).sort((a, b) => a - b)[2]; assert.ok(ms < 400, `${ms} ms`) })

test('Claude cannot answer the question itself, through the real hook', mac, () => { const k = kit({ auto: 'unasked' }), m = hook(k, 'PostToolUse', write(k)).out, q = JSON.parse(m).hookSpecificOutput.additionalContext.match(/Question: (.+)/)[1]; assert.match(hook(k, 'PreToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [], answers: { [q]: 'No' } } }).out, /come from the user/); assert.equal(hook(k, 'PreToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [] } }).out, '') })
test('a worktree outside the allowed folder is not sent', c, () => { const k = kit({ auto: true }); k.sh('git worktree add -q ../elsewhere -b e'); const w = at(k, `${k.t}/elsewhere`); w.edit('app.js', 'BUG\n'); w.stop(); assert.deepEqual(k.calls(), []) })
test('a private folder reached by a relative path, or a project outside the folder, keeps the messages', c, () => {
  for (const [left, cmd] of [[true, 'cat ../client/app.js'], [false, 'cat ../client/app.js'], [false, 'cd .. && cat client/app.js']]) { const k = kit({ auto: true }), d = other(k, 'client'); if (left) k.say(`pair never ${d}`); k.say('HUSH'); k.pre('Bash', { command: cmd }); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.equal(k.calls().length, 1); assert.ok(!seen(k).includes('HUSH'), cmd) }
  const k = kit({ auto: true }); k.say('PLAIN TALK'); k.bash('cat user.js && ls /usr/bin | head -1'); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.ok(seen(k).includes('PLAIN TALK'))
})
test('saying yes twice changes nothing', c, () => { const k = kit({ auto: true }); k.say(`pair yes ${k.repo}`); k.say(`pair yes ${k.repo}`); k.edit('app.js', 'BUG\n'); assert.equal(k.stop().decision, 'block') })
test('with its own hooks folder, the branch being pushed is the one read', c, () => { const k = kit({ auto: true }); online(k); k.sh('mkdir .husky && git config core.hooksPath .husky && git checkout -q -b feature && echo BUG > f.js && git add f.js && git commit -qm f && git checkout -q main'); k.say('x'); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.match(k.bash('git push origin feature').denied, /found problems/); assert.match(k.bash('git push --receive-pack=x origin main').denied, /plain git push/); assert.equal(k.agent('git --git-dir=../o.git branch').out.includes('feature'), false) })
test('once the plugin is gone, pushes are not held', c, () => { const k = kit({ auto: true }); online(k); k.say('x'); k.edit('app.js', 'BUG\n'); k.bash('git commit -qam x'); assert.match(k.agent(push).out, /not checked/); const q = kit({ auto: true }); online(q); q.say('x'); q.edit('app.js', 'BUG\n'); assert.match(k.reason(q.pre('Bash', { command: 'git push origin main', run_in_background: true })), /foreground/) })
test('pair off touches one project only', c, () => { const k = kit({ auto: 'unasked' }), b = other(k, 'b'); k.say(`pair yes ${b}`); k.say(`pair yes ${k.repo}`); k.say('x'); k.edit('app.js', 'let a = 2\n'); at(k, b).edit('app.js', 'BUG\n'); k.say('pair off'); assert.match(k.stop().reason, /found problems/); assert.match(k.say('pair on b').reason, /b: on/); assert.match(k.hook('UserPromptSubmit', { cwd: k.t, prompt: 'pair off' }).reason, /Say which project/) })
test('reading a project next to the allowed one keeps the messages, through the real hook', mac, () => {
  const k = kit({ auto: true }), d = other(k, 'client'), read = f => hook(k, 'PreToolUse', { cwd: k.t, tool_name: 'Read', tool_input: { file_path: f } }), is = () => JSON.parse(fs.readFileSync(`${k.home}/sessions/s1.json`, 'utf8')).private
  k.say('HUSH'); read(`${k.repo}/app.js`); assert.ok(!is()); read(`${d}/app.js`); assert.ok(is())
})
test('what a closed session or another project left behind holds nothing', c, () => {
  const k = kit({ auto: true }); online(k); k.say('x'); k.edit('app.js', 'BUG\n'); k.sh('git commit -qam x'); k.pre('Bash', { command: 'sleep 1' }); const d = `${k.home}/running`, f = `${d}/${fs.readdirSync(d)[0]}`, b = JSON.parse(fs.readFileSync(f)); assert.match(k.agent(push).out, /not reviewed/)
  fs.writeFileSync(f, JSON.stringify({ ...b, common: '/other/.git' })); assert.match(k.agent('git push -q --dry-run origin HEAD:main').out, /not checked/); fs.writeFileSync(f, JSON.stringify({ ...b, session: 'closed' })); assert.equal(k.agent(push).code, 0)
})
test('a wrong or shared name switches nothing off', c, () => {
  const k = kit({ auto: true }); k.say('x'); k.edit('app.js', 'BUG\n'); assert.match(k.say('pair off nope').reason, /Nothing changed/); assert.equal(k.stop().decision, 'block')
  fs.mkdirSync(`${k.t}/two`); const d = other(k, 'two/repo'); k.say(`pair yes ${d}`); at(k, d).edit('app.js', 'let a = 2\n'); assert.match(k.say('pair off repo').reason, /Several projects/)
})
test('a refused command leaves no marker, and reading a git setting is allowed', c, () => { const k = kit({ auto: true }); k.say('x'); assert.ok(k.bash('git -c core.hooksPath=/dev/null push').denied); assert.ok(k.bash('git config core.hooksPath /dev/null').denied); assert.deepEqual(fs.readdirSync(`${k.home}/running`), []); assert.ok(!k.bash('git config core.hooksPath; git status -sb').denied); assert.deepEqual(fs.readdirSync(`${k.home}/running`), []) })
test('two first edits at once keep the push hook that was there', c, async () => {
  const k = kit({ auto: true }), h = `${k.repo}/.git/hooks/pre-push`; fs.writeFileSync(h, '#!/bin/sh\necho mine\n', { mode: 0o755 }); k.say('x'); const { spawn } = await import('node:child_process')
  fs.writeFileSync(`${k.t}/slow.cjs`, `const fs = require('fs'), was = fs.existsSync; fs.existsSync = p => { const x = was(p); if (/before-pair$/.test(p)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, +process.env.SLOW); return x }`)
  await Promise.all([700, 1400].map(SLOW => new Promise(ok => { const p = spawn(process.execPath, [k.raw.PAIR, 'hook', 'claude'], { cwd: k.repo, env: { ...k.raw.env, NODE_OPTIONS: `--require ${k.t}/slow.cjs`, SLOW } }); p.on('close', ok); p.stdin.end(JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: 'PreToolUse', ...write(k) })) })))
  assert.match(fs.readFileSync(`${h}.before-pair`, 'utf8'), /echo mine/); assert.match(fs.readFileSync(h, 'utf8'), /ultrapowers pair/)
})
test('a project in a temporary or hidden folder keeps the messages; a tool does not', c, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pairclient-'))
  for (const [dir, hush] of [[tmp, true], ['.work/client', true], ['.nvm', false]]) { const k = kit({ auto: true }), d = path.resolve(k.t, dir); k.sh(`mkdir -p '${d}' && git init -q '${d}' && echo 1 > '${d}/a.js'`); k.say('HUSH'); k.pre('Read', { file_path: `${d}/a.js` }); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.equal(k.calls().length, 1); assert.equal(!seen(k).includes('HUSH'), hush, dir) }
  fs.rmSync(tmp, { recursive: true })
})
test('a link inside the allowed folder that leads out of it keeps the messages, through the real hook', mac, () => {
  for (const [to, f] of [['client', 'link/app.js'], ['client/app.js', 'link']]) { const k = kit({ auto: true }); other(k, 'client'); fs.symlinkSync(`${k.t}/${to}`, `${k.repo}/link`); k.say('HUSH'); hook(k, 'PreToolUse', { tool_name: 'Read', tool_input: { file_path: `${k.repo}/${f}` } }); assert.ok(JSON.parse(fs.readFileSync(`${k.home}/sessions/s1.json`, 'utf8')).private, to) }
})
test('leaving out a folder of projects, or one inside a project, leaves out their other clones', c, () => {
  for (const left of ['client', 'client/app/sub']) {
    const k = kit({ auto: 'unasked' }); online(k); fs.mkdirSync(`${k.t}/work/client`, { recursive: true }); k.sh('git clone -q ../o.git ../work/client/app; mkdir ../work/client/app/sub; git clone -q ../o.git ../work/copy'); k.say(`pair yes ${k.t}/work`); k.say(`pair never ${k.t}/work/${left}`)
    const r = at(k, `${k.t}/work/copy`); r.edit('app.js', 'BUG\n'); r.stop(); assert.deepEqual(k.calls(), [], left); k.say(`pair allow ${k.t}/work/${left}`); r.edit('app.js', 'BUG 2\n'); r.stop(); assert.equal(k.calls().length, 1)
  }
})
test('a whole test run is remembered when it ran in the sandbox', mac, () => { const k = kit({ auto: true }); k.write('package.json', JSON.stringify({ scripts: { test: 'true' } })); k.sh('git add . && git commit -qm p'); k.say('x'); const r = k.bash('npm test'); assert.equal(r.code, 0, r.out); assert.match(fs.readFileSync(`${k.home}/tests.json`, 'utf8'), /"npm test"/) })
test('with its own hooks folder, a push that cannot be read is not run', c, () => { const k = kit({ auto: true }); online(k); k.sh('mkdir .husky && git config core.hooksPath .husky && git remote set-url origin ../gone.git'); k.say('x'); k.edit('app.js', 'BUG\n'); k.bash('git commit -qam x'); assert.match(k.bash(push).denied || '', /could not be read/) })
test('a new repo is not created and pushed in one command', c, () => {
  const k = kit({ auto: 'unasked' }); fs.mkdirSync(`${k.t}/work/app`, { recursive: true }); k.say(`pair yes ${k.t}/work`); const pre = (cwd, command) => k.reason(k.hook('PreToolUse', { cwd, tool_name: 'Bash', tool_input: { command } }))
  for (const [d, x] of [['app', 'git init -q'], ['', 'mkdir n && cd n && git init -q -b main'], ['', 'git clone -q ../repo n && cd n']]) assert.match(pre(`${k.t}/work/${d}`, `${x} && git add . && git commit -qm a && git push origin main`), /of its own/, x)
  assert.equal(pre(`${k.t}/work/app`, 'git init -q && git add . && git commit -qm "push it"'), ''); k.sh('git clone -q . ../work/old'); assert.equal(pre(`${k.t}/work`, 'cd old && git submodule init && git push origin main'), '')
})
test('a linked push hook stays a link, so later changes to it run', c, () => { const k = kit({ auto: true }); online(k); fs.writeFileSync(`${k.t}/mine.sh`, '#!/bin/sh\necho old >&2\n', { mode: 0o755 }); fs.symlinkSync('../../../mine.sh', `${k.repo}/.git/hooks/pre-push`); k.say('x'); k.edit('app.js', 'let a = 2\n'); fs.writeFileSync(`${k.t}/mine.sh`, '#!/bin/sh\necho new one >&2\n'); assert.match(k.user('git push -q origin main:refs/heads/z').out, /new one/) })
test('allowing one folder again does not touch another one left out, nor what an older file held', c, () => {
  const make = () => { const k = kit({ auto: 'unasked' }); online(k); fs.mkdirSync(`${k.t}/work`); k.sh('for d in one two copy; do git clone -q ../o.git ../work/$d; done; mkdir ../work/plain'); k.say(`pair yes ${k.t}/work`); return k }
  const copy = (k, s = 'BUG\n') => { const r = at(k, `${k.t}/work/copy`); r.edit('app.js', s); r.stop(); return k.calls().length }
  const k = make(); for (const d of ['one', 'two']) k.say(`pair never ${k.t}/work/${d}`); k.say(`pair allow ${k.t}/work/one`); assert.equal(copy(k), 0); k.say(`pair allow ${k.t}/work/two`); assert.equal(copy(k, 'BUG 2\n'), 1)
  for (const gone of [false, true]) { const q = make(), f = `${q.home}/consent.json`; q.say(`pair never ${q.t}/work/one`); const { left, ...old } = JSON.parse(fs.readFileSync(f)); fs.writeFileSync(f, JSON.stringify(old, null, 1)); if (gone) fs.rmSync(`${q.t}/work/one`, { recursive: true }); q.say(`pair never ${q.t}/work/plain`); q.say(`pair allow ${q.t}/work/plain`); assert.equal(copy(q), 0) }
})
test('projects deep inside a folder left out are found; when not all were looked at, it says so', c, () => {
  const k = kit({ auto: 'unasked' }); online(k); k.sh('mkdir -p ../work/client/a/b/c/d && git init -q ../work/client/a && git clone -q ../o.git ../work/client/a/b/c/d/app && git clone -q ../o.git ../work/copy'); k.say(`pair yes ${k.t}/work`); assert.ok(!/not every project/i.test(k.say(`pair never ${k.t}/work/client`).reason))
  const r = at(k, `${k.t}/work/copy`); r.edit('app.js', 'BUG\n'); r.stop(); assert.deepEqual(k.calls(), []); fs.writeFileSync(`${k.home}/config.json`, '{"walk":2}'); assert.match(k.say(`pair never ${k.t}/work/client`).reason, /not every project/i)
})
test('a whole test run from the folder above is remembered for that project alone', mac, () => {
  const k = kit({ auto: true }), run = c => { const i = { cwd: k.t, tool_name: 'Bash' }, command = k.hook('PreToolUse', { ...i, tool_input: { command: c } })?.hookSpecificOutput?.updatedInput?.command || c, x = k.agent(command, k.t); k.hook(x.code ? 'PostToolUseFailure' : 'PostToolUse', { ...i, tool_input: { command }, tool_response: x.out }) }, saved = () => (fs.existsSync(`${k.home}/tests.json`) ? JSON.parse(fs.readFileSync(`${k.home}/tests.json`)) : {})
  k.write('package.json', JSON.stringify({ scripts: { test: 'test -f ok' } })); k.sh('git add . && git commit -qm p'); k.hook('UserPromptSubmit', { cwd: k.t, prompt: 'x' }); run('cd repo && npm test'); run('cd repo && npm test -- one'); assert.deepEqual(saved(), {}); k.write('ok', ''); run('cd repo && npm test -- one'); assert.deepEqual(saved(), {}); run('cd repo && npm test'); assert.deepEqual(saved(), { [`${k.repo}/.git`]: 'npm test' })
})
test('a linked push hook whose script is missing right now is kept too', c, () => { const k = kit({ auto: true }), h = `${k.repo}/.git/hooks/pre-push`; fs.symlinkSync('../../later.sh', h); k.say('x'); k.edit('app.js', 'let a = 2\n'); assert.equal(fs.readlinkSync(`${h}.before-pair`), '../../later.sh'); assert.match(fs.readFileSync(h, 'utf8'), /ultrapowers pair/) })
test('patterns and variables in a command lead to a private folder too', c, () => {
  for (const cmd of ['cat ../client/*.js', 'cat ../cl*/app.js', 'cat ../{client,none}/app.js', 'cat "$HOME/client/app.js"', 'D=../client; cat $D/app.js']) { const k = kit({ auto: true }); other(k, 'client'); k.say('HUSH'); k.pre('Bash', { command: cmd }); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.equal(k.calls().length, 1); assert.ok(!seen(k).includes('HUSH'), cmd) }
  const k = kit({ auto: true }); k.say('PLAIN TALK'); k.pre('Bash', { command: 'cat *.js "$HOME"/repo/a*.js' }); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.ok(seen(k).includes('PLAIN TALK'))
})
test('an older file with a folder that is gone keeps its other copies left out', c, () => {
  const k = kit({ auto: 'unasked' }), f = `${k.home}/consent.json`, w = `${k.t}/work`; online(k); fs.mkdirSync(w); k.sh('for d in one two copy; do git clone -q ../o.git ../work/$d; done'); k.say(`pair yes ${w}`); for (const d of ['one', 'two']) k.say(`pair never ${w}/${d}`)
  const { left, ...old } = JSON.parse(fs.readFileSync(f)); fs.writeFileSync(f, JSON.stringify(old, null, 1)); fs.rmSync(`${w}/one`, { recursive: true }); assert.match(k.say(`pair allow ${w}/two`).reason, /still left out/); const r = at(k, `${w}/copy`); r.edit('app.js', 'BUG\n'); r.stop(); assert.deepEqual(k.calls(), [])
  assert.match(k.say(`pair allow ${w}/one`).reason, /no longer/); r.edit('app.js', 'BUG 2\n'); r.stop(); assert.equal(k.calls().length, 1)
})
test('a push is held however its folder is written; one that cannot be read is not run', c, () => {
  const k = kit({ auto: true }); online(k); k.sh('echo BUG > app.js && git commit -qam x'); k.hook('UserPromptSubmit', { cwd: k.t, prompt: 'x' }); const pre = command => k.reason(k.hook('PreToolUse', { cwd: k.t, tool_name: 'Bash', tool_input: { command } }))
  for (const cmd of [`cd "$HOME/repo" && ${push}`, `D=~/repo && git -C $D push -q origin main`, `for d in repo; do cd $d && ${push}; done`]) { assert.equal(pre(cmd), ''); assert.match(k.agent(cmd, k.t).out, /not reviewed/, cmd) }
  for (const cmd of [`cd $(ls -d repo) && ${push}`, `for d in repo other; do cd $d && ${push}; done`]) assert.match(pre(cmd), /written out/, cmd)
})
test('a file written by its relative name from the folder above counts', mac, () => { const k = kit({ auto: true }); fs.writeFileSync(`${k.t}/src.js`, 'BUG\n'); k.hook('UserPromptSubmit', { cwd: k.t, prompt: 'x' }); for (const command of ['cp src.js repo/new.js', 'cp src.js repo']) { const q = kit({ auto: true }); fs.writeFileSync(`${q.t}/src.js`, 'BUG\n'); q.hook('UserPromptSubmit', { cwd: q.t, prompt: 'x' }); assert.equal(q.bash(command, { cwd: q.t }).code, 0); assert.equal(q.stop({ cwd: q.t }).decision, 'block', command) } })
test('a test run is not remembered for another project', c, () => {
  const k = kit({ auto: true }), ran = (cwd, command) => { k.hook('PostToolUse', { cwd, tool_name: 'Bash', tool_input: { command }, tool_response: '' }); return fs.existsSync(`${k.home}/tests.json`) }
  assert.ok(!ran(k.repo, 'cd "$HOME/other" && npm test')); assert.ok(!ran(k.repo, 'cd "$NOWHERE/x" && npm test')); assert.ok(ran(k.repo, 'cd repo && npm test')) // the last one: the app already reports the folder it moved to
})
test('tool calls at the same time do not undo a private session', c, async () => {
  const k = kit({ auto: true }), d = other(k, 'client'); k.hook('UserPromptSubmit', { cwd: k.t, prompt: 'HUSH' }); const { spawn } = await import('node:child_process')
  fs.writeFileSync(`${k.t}/slow.cjs`, `const fs = require('fs'), was = fs.readFileSync; fs.readFileSync = (p, ...a) => { const x = was(p, ...a); if (/sessions.s1\\.json$/.test(p)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 700); return x }`)
  const go = (i, e) => new Promise(ok => { const p = spawn(process.execPath, [k.raw.PAIR, 'hook', 'claude'], { cwd: k.t, env: { ...k.raw.env, ...e } }); p.on('close', ok); p.stdin.end(JSON.stringify({ session_id: 's1', cwd: k.t, hook_event_name: 'PreToolUse', ...i })) })
  const edit = go(write(k), { NODE_OPTIONS: `--require ${k.t}/slow.cjs` }); await new Promise(r => setTimeout(r, 1150)); await go({ tool_name: 'Read', tool_input: { file_path: `${d}/app.js` } }); await edit
  k.write('app.js', 'let a = 2\n'); k.stop(); assert.equal(k.calls().length, 1); assert.ok(!seen(k).includes('HUSH'))
})
test('a project with spaces in its name can be switched off by name', c, () => {
  const k = kit({ auto: true }), d = other(k, 'My App'); k.say(`pair yes ${d}`); k.say('x'); k.edit('app.js', 'let a = 2\n'); at(k, d).edit('app.js', 'let a = 2\n'); assert.match(k.hook('UserPromptSubmit', { cwd: k.t, prompt: 'pair off' }).reason, /pair off My App/)
  assert.match(k.say('pair off My App').reason, /My App: OFF/); assert.match(k.say('pair on "My App"').reason, /My App: on/); assert.notEqual(k.say('pair on this with me, please')?.decision, 'block')
})

test('nested patterns, loops and mixed quotes lead to a private folder too', c, () => {
  for (const cmd of ['cat ../client/**/*.js', 'cat ../**/deep.js', 'for f in ../client/src/lib/*.js; do cat "$f"; done', 'cat "$HOME"/client/src/lib/deep.js', `cat "$HOME"/'client'/src/li*/deep.js`, `bash -c 'cd ../client && cat app.js'`]) { const k = kit({ auto: true }), d = other(k, 'client'); fs.mkdirSync(`${d}/src/lib`, { recursive: true }); fs.writeFileSync(`${d}/src/lib/deep.js`, '1\n'); k.say('HUSH'); k.pre('Bash', { command: cmd }); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.equal(k.calls().length, 1); assert.ok(!seen(k).includes('HUSH'), cmd) }
  const k = kit({ auto: true }); k.write('src/lib/deep.js', '1\n'); k.say('PLAIN TALK'); k.pre('Bash', { command: 'cat **/*.js "$PWD"/src/**/*.js' }); k.edit('app.js', 'let a = 2\n'); k.stop(); assert.ok(seen(k).includes('PLAIN TALK'))
})
test('a push is held in every spelling of its folder, also before the first review there', c, () => {
  const k = kit({ auto: 'unasked' }), w = `${k.t}/work`; online(k); fs.mkdirSync(w); k.say(`pair yes ${w}`); k.hook('UserPromptSubmit', { cwd: w, prompt: 'x' })
  ;['cd "$HOME"/work/A && P', `cd "$HOME"/'work'/A && P`, 'cd ${HOME}/work/A; P', 'cd "$PWD"/A && P', 'cd "$(pwd)/A" && P', 'cd My\\ App && P', 'cd "My (old) App" && P', 'R="$HOME"/work && cd "$R"/A && P', 'export R=~/work/A; git -C "$R" P', `bash -c 'cd A && P'`, "# don't stop\ncd 'A' && P", 'cd -P -- A && P', '(cd A && P)', 'cd A* && P', 'git --git-dir=A/.git --work-tree=A P', 'if true; then cd A; P; fi'].forEach((x, i) => {
    const name = x.includes('\\ ') ? 'My App' : x.includes('(old)') ? 'My (old) App' : `A${i}`, d = `${w}/${name}`; k.sh(`git clone -q ../o.git '${d}' && cd '${d}' && git config user.name t && git config user.email t@t && echo BUG > app.js && git commit -qam x`)
    const cmd = x.replace(/\bA(?=[\s/';*&"]|$)/g, m => (name[0] === 'A' ? name : m)).replace(/git (.*)P$/, 'git $1push -q origin HEAD:main').replace(/P(?=$|[;)'])/, push), r = k.hook('PreToolUse', { cwd: w, tool_name: 'Bash', tool_input: { command: cmd } }); assert.equal(k.reason(r), '', cmd); assert.match(k.agent(cmd, w).out, /not reviewed/, cmd)
  })
})
test('a push whose folder is found by a shortcut of the user is held as well', c, () => {
  const k = kit({ auto: true }); online(k); k.say('x'); k.edit('app.js', 'BUG\n'); k.stop(); k.sh('git commit -qam x'); fs.writeFileSync(`${k.t}/go.sh`, 'jump() { cd repo; }\n'); const i = { session_id: 's1', cwd: k.t, tool_name: 'Bash', tool_input: { command: `. ./go.sh; jump; ${push}` } }
  k.hook('PreToolUse', i); const r = k.agent(i.tool_input.command, k.t); assert.match(r.out, /not reviewed/); assert.match(k.hook('PostToolUseFailure', { ...i, tool_response: r.out }).hookSpecificOutput.additionalContext, /found problems/)
})
test('a test run in a folder of a project is not taken for the whole project', c, () => { const k = kit({ auto: true }); k.write('frontend/package.json', '{}'); for (const command of ['cd "$PWD"/frontend && npm test', `cd "$HOME"/'repo'/frontend && npm test`, 'cd front* && npm test']) { k.hook('PostToolUse', { tool_name: 'Bash', tool_input: { command }, tool_response: '' }); assert.ok(!fs.existsSync(`${k.home}/tests.json`), command) } k.hook('PostToolUse', { cwd: k.t, tool_name: 'Bash', tool_input: { command: 'cd "$PWD"/repo && npm test' }, tool_response: '' }); assert.ok(fs.existsSync(`${k.home}/tests.json`)) })
test('going back to an earlier folder that is not known never counts for this project', c, () => {
  const k = kit({ auto: true }); online(k); const run = command => { k.hook('PostToolUse', { tool_name: 'Bash', tool_input: { command }, tool_response: '' }); return fs.existsSync(`${k.home}/tests.json`) }
  for (const cmd of ['cd - && npm test', 'cd -- - && npm test', 'cd - && cd - && npm test']) assert.ok(!run(cmd), cmd)
  k.sh('echo BUG > app.js && git commit -qam x'); k.say('x'); for (const cmd of ['cd -', 'popd', 'pushd']) assert.match(k.reason(k.hook('PreToolUse', { tool_name: 'Bash', tool_input: { command: `${cmd} && ${push}` } })), /written out/, cmd)
  assert.equal(k.reason(k.hook('PreToolUse', { cwd: k.t, tool_name: 'Bash', tool_input: { command: `cd repo && cd .. && cd - && ${push}` } })), '')
})
test('a script written inside the command counts as writing the files it names', mac, () => {
  const k = kit({ auto: true }); k.hook('UserPromptSubmit', { cwd: k.t, prompt: 'x' })
  for (const command of [`python3 -c "open('repo/app.js', 'w').write('x')"`, `node -e 'require("fs").writeFileSync("repo/new.js", "x")'`, `python3 - <<'E'\nopen('repo/app.js', 'w').write('x')\nE`]) { const q = kit({ auto: true }); q.hook('UserPromptSubmit', { cwd: q.t, prompt: 'x' }); assert.equal(q.bash(command, { cwd: q.t }).code, 0); assert.match(q.stop({ cwd: q.t }).systemMessage, /APPROVED/, command) }
})
test('searching a folder that holds a private project keeps the messages', c, () => {
  const make = never => { const k = kit({ auto: 'unasked' }), w = `${k.t}/work`; fs.mkdirSync(w); for (const n of ['mine', 'client']) other(k, `work/${n}`); k.say(`pair yes ${w}`); if (never) k.hook('UserPromptSubmit', { cwd: w, prompt: `pair never ${w}/client` }); k.hook('UserPromptSubmit', { cwd: w, prompt: 'HUSH' }); return { k, w } }
  const kept = ({ k, w }, i, cwd = w) => { k.hook('PreToolUse', { cwd, ...i }); return !!JSON.parse(fs.readFileSync(`${k.home}/sessions/s1.json`, 'utf8')).private }
  const sh = command => ({ tool_name: 'Bash', tool_input: { command } }), of = (tool_name, tool_input) => ({ tool_name, tool_input })
  for (const i of [of('Grep', { pattern: 'x', glob: 'client/**/*.js' }), of('Grep', { pattern: 'x' }), of('Glob', { pattern: 'client/*' }), of('Glob', { pattern: '**/*.js' }), sh('grep -rn x .'), sh('rg x'), sh('find . -name "*.js"')]) assert.ok(kept(make(true), i), JSON.stringify(i))
  for (const i of [of('Grep', { pattern: 'x', glob: 'mine/**/*.js' }), of('Glob', { pattern: 'mine/*' }), sh('grep -rn x mine'), sh('ls')]) assert.ok(!kept(make(true), i), JSON.stringify(i))
  assert.ok(!kept(make(false), of('Grep', { pattern: 'x' }))); { const m = make(false); assert.ok(kept(m, of('Grep', { pattern: 'x', path: m.k.t }))) } { const m = make(false); assert.ok(kept(m, of('Glob', { pattern: '../repo/*' }))) }
})
test('a search that leaves the allowed folder by its pattern is noticed by the real hook', mac, () => { for (const i of [{ tool_name: 'Glob', tool_input: { pattern: '../client/*' } }, { tool_name: 'Grep', tool_input: { pattern: 'x', path: '.', glob: '../client/*' } }]) { const k = kit({ auto: true }); other(k, 'client'); k.say('HUSH'); hook(k, 'PreToolUse', i); assert.ok(JSON.parse(fs.readFileSync(`${k.home}/sessions/s1.json`, 'utf8')).private) } })
test('with its own hooks folder, a push inside a script is not run either', c, () => {
  const k = kit({ auto: true }); online(k); k.sh('mkdir .husky && git config core.hooksPath .husky'); k.say('x'); k.edit('app.js', 'BUG\n'); k.bash('git commit -qam x'); const pre = command => k.reason(k.pre('Bash', { command }))
  for (const x of [`bash -c '${push}'`, `sh -c "cd . && ${push}"`, `eval "${push}"`, `echo '${push}' | sh`, `bash <<'X'\n${push}\nX`, `python3 -c "import os; os.system('${push}')"`]) assert.match(pre(x), /of its own/, x)
  for (const x of ['git commit --allow-empty -m "explain git push"', `cat <<'X'\n${push}\nX`, 'echo "then git push"']) assert.equal(pre(x), '', x); assert.match(pre(`bash -c '${push} --no-verify'`), /not allowed/)
})
test('a test run in the background proves nothing yet', c, () => { const k = kit({ auto: true }), run = (i, r) => { k.hook('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test', ...i }, tool_response: r }); return fs.existsSync(`${k.home}/tests.json`) }; assert.ok(!run({ run_in_background: true }, {})); assert.ok(!run({}, { stdout: '', backgroundTaskId: 'b1' })); assert.ok(run({}, { stdout: 'ok' })) })
test('a search in a private project counts whatever its pattern starts with', c, () => {
  for (const [tool_input, hush] of [[{ glob: '/src/*.js', path: 'client' }, true], [{ glob: '/client/*.js', path: '.' }, true], [{ glob: '../x/*.js', path: 'client' }, true], [{ glob: '/mine/*.js', path: '.' }, false]]) {
    const k = kit({ auto: 'unasked' }), w = `${k.t}/work`; fs.mkdirSync(w); for (const n of ['mine', 'client']) other(k, `work/${n}`); k.say(`pair yes ${w}`); k.hook('UserPromptSubmit', { cwd: w, prompt: `pair never ${w}/client` }); k.hook('UserPromptSubmit', { cwd: w, prompt: 'HUSH' })
    k.hook('PreToolUse', { cwd: w, tool_name: 'Grep', tool_input: { pattern: 'x', ...tool_input } }); assert.equal(!!JSON.parse(fs.readFileSync(`${k.home}/sessions/s1.json`, 'utf8')).private, hush, JSON.stringify(tool_input))
  }
})

// Homebrew keeps its own folder as a git repo. Its programs are used in almost every command, so naming one says nothing about the user's projects.
const brew = () => {
  const k = kit({ auto: true }), b = other(k, 'brew'); for (const d of ['bin/__pycache__', 'sbin', 'Cellar/x/1/bin']) fs.mkdirSync(`${b}/${d}`, { recursive: true }); fs.writeFileSync(`${b}/Cellar/x/1/bin/x`, '#!/bin/sh\n'); fs.symlinkSync('../Cellar/x/1/bin/x', `${b}/bin/x`)
  k.sh(`git init -q ${b}/inner && git -C ${b} worktree add -q ${b}/sbin/tree`); fs.writeFileSync(`${b}/inner/s.js`, 'x'); fs.symlinkSync('../inner/s.js', `${b}/bin/leak`); fs.writeFileSync(`${k.home}/config.json`, JSON.stringify({ tools: [b], budget: { lines: 0, files: 0 } })); k.say('HUSH'); return { k, b }
}
const hidden = k => JSON.parse(fs.readFileSync(`${k.home}/sessions/s1.json`, 'utf8')).private
test('using a program of Homebrew does not hide the messages', c, () => {
  const { k, b } = brew(); for (const x of [`export PATH="${b}/bin:/usr/bin"; ls`, `${b}/bin/x --version`, `ls ${b}/Cellar/x/1/bin`, `ls ${b}`, `ls -ltr ${b}/bin`, `export HOMEBREW_PREFIX=${b}; ${b}/bin/x`, `export PKG_CONFIG_PATH="${b}/Cellar/x:$PKG_CONFIG_PATH"; pkg-config --libs x`, `P=${b}/bin:/usr/bin; echo $P`, `[ -d ${b} ] && echo yes`, `bash -c 'export PATH=${b}/bin:/usr/bin; ls'`, `clang -I${b}/Cellar app.c`, `git commit -m "uses ${b} now"`, `${b}/bin/x app.js | grep -r let .`]) { k.pre('Bash', { command: x }); assert.ok(!hidden(k), x) }
  k.edit('app.js', 'let a = 2\n'); k.stop(); assert.match(seen(k), /HUSH/)
})
test('everything else in the folder of Homebrew still hides them', c, () => {
  for (const x of [b => `cat ${b}/inner/.git/HEAD`, b => `cat ${b}/sbin/tree/app.js`, b => `cat ${b}/bin/leak`, b => `cat ${b}/bin/*`, b => `cd ${b} && ls`, b => `timeout 30 rg --no-ignore x ${b}`, b => `timeout 30 rg --no-ignore 'let a' ${b}/sbin`, b => `timeout 30 rg --follow --no-ignore x ${b}/bin`, b => `rg --follow x ${b}/bin`, b => `P=${b}; timeout 5 rg x $P`, b => `ls -d ${b} | xargs rg x`, b => `ls -R ${b}`, b => `tar -cf out.tar --directory=${b} .`, b => `rg x $(ls -d ${b})`, b => `bash -c "rg x ${b}"`, b => `python3 -c "import os; print(list(os.walk('${b}')))"`, b => `python3 - <<'X'\nimport os\nos.walk('${b}')\nX`, b => `cp -R ${b}/bin out`]) { const { k, b } = brew(); k.pre('Bash', { command: x(b) }); assert.ok(hidden(k), x('brew')) }
  const g = brew(); g.k.pre('Grep', { pattern: 'x', path: `${g.b}/bin` }); assert.ok(hidden(g.k))
  const s = brew(); s.k.pre('Grep', { pattern: 'x', path: s.b }); assert.ok(hidden(s.k))
  const n = brew(); n.k.say(`pair never ${n.b}`); n.k.pre('Bash', { command: `${n.b}/bin/x` }); assert.ok(hidden(n.k))
  const q = brew(), o = other(q.k, 'client'); for (const d of [q.b, o]) q.k.sh(`git -C ${d} remote add origin https://example.org/client.git`); q.k.say(`pair never ${o}`); q.k.pre('Bash', { command: `${q.b}/bin/x` }); assert.ok(hidden(q.k))
})
test('the notice names the folder the user left out, and comes also in a chat opened above the allowed folder', c, () => {
  const k = kit({ auto: true }), d = other(k, 'client'); fs.mkdirSync(`${d}/src`); fs.writeFileSync(`${d}/src/a.js`, '1'); k.say(`pair never ${d}`); k.say('x'); k.pre('Bash', { command: `cat ${d}/src/a.js` }); k.edit('app.js', 'let a = 2\n'); assert.match(k.stop().systemMessage, /Claude opened \S*client\. /)
  const q = kit({ auto: true }), e = other(q, 'client'), s = { session_id: 's5', cwd: q.t }; q.hook('UserPromptSubmit', { ...s, prompt: 'x' }); q.hook('PreToolUse', { ...s, tool_name: 'Read', tool_input: { file_path: `${e}/app.js` } }); assert.match(q.hook('Stop', s).systemMessage, /Claude opened \S*client\. /); assert.equal(q.hook('Stop', s), null)
  const o = { session_id: 's6', cwd: e }; q.hook('UserPromptSubmit', { ...o, prompt: 'x' }); q.hook('PreToolUse', { ...o, tool_name: 'Read', tool_input: { file_path: `${e}/app.js` } }); assert.equal(q.hook('Stop', o), null) // a chat that lives elsewhere has nothing to do with Codex
})
test('the user is told once why the messages are hidden, and only the user', c, () => {
  const k = kit({ auto: true }), d = other(k, 'client'); k.say('HUSH'); k.pre('Bash', { command: `cat ${d}/app.js` }); k.edit('app.js', 'let a = 2\n'); const m = k.stop().systemMessage
  assert.match(m, /Codex does not see your messages in this chat, because Claude opened \S*client\./); assert.ok(!seen(k).includes(d)); assert.match(seen(k), /Do not report that something was not asked for/); k.say('y'); k.edit('app.js', 'let a = 3\n'); assert.ok(!/does not see/.test(k.stop().systemMessage))
  const q = kit({ auto: true }); q.say('x'); q.pre('Bash', { command: 'cd - && cat app.js' }); assert.equal(hidden(q), true); q.edit('app.js', 'let a = 2\n'); assert.match(q.stop().systemMessage, /because a command could have opened a project outside/)
})
