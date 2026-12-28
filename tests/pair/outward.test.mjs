// What reaches other people or moves money waits for the user's yes, with and without Codex. Runs the real hooks against a real remote.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { kit } from './kit.mjs'
const c = { concurrency: 4 }, HOOKS = path.resolve(import.meta.dirname, '../../hooks')
const RULE = 'Bash(git push *)', MAIL = 'mcp__claude_ai_Gmail__send_message', mail = { to: ['ana@shop.com'], subject: 'News', body: 'Hi' }
const AUTO = 'When work has passed its checks and customers will not notice it, may Claude publish it by itself?', WHAT = 'What may Claude publish or send without asking you first?', WHERE = 'Where does this apply?'
let calls = 100
// A project that is online. codex: Codex checks it. Every call goes through both hooks, as in the app.
function site({ codex = false, bare = false, env = {} } = {}) {
  const k = kit({ auto: codex ? true : 'unasked' }), bin = `${k.t}/bin`, e = { ...k.raw.env, HOME: k.t, CLAUDE_CONFIG_DIR: `${k.t}/.claude`, CLAUDE_CODE_ENTRYPOINT: 'cli', PAIR_WAIT: '1', PATH: `${bin}:${process.env.PATH}`, ...env }
  fs.mkdirSync(bin); fs.mkdirSync(`${k.t}/.claude`); if (!codex) delete e.PAIR_FAKE
  for (const n of ['vercel', 'wrangler', 'resend', 'stripe', 'npx']) fs.writeFileSync(`${bin}/${n}`, `#!/bin/sh\necho ${n} "$@" >> ${k.t}/ran\n`, { mode: 0o755 })
  fs.writeFileSync(`${bin}/gh`, `#!/bin/sh\ncase "$*" in *"pr view"*) cat ${k.t}/pr.json;; *) echo gh "$@" >> ${k.t}/ran;; esac\n`, { mode: 0o755 })
  k.sh('git init -q --bare -b main ../o.git && git remote add origin ../o.git'); if (!bare) k.sh('git push -qu origin main && git remote set-head origin main')
  const run = (hook, name, x) => { const r = spawnSync('bash', [`${HOOKS}/${hook}`], { cwd: k.repo, env: e, input: JSON.stringify({ session_id: 's1', cwd: k.repo, hook_event_name: name, ...x }), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null }
  const both = (name, x) => (codex ? ['pair', 'ask-first'] : ['ask-first']).map(h => run(h, name, x)).filter(Boolean)
  const o = { k, e, bin, ran: () => (fs.existsSync(`${k.t}/ran`) ? fs.readFileSync(`${k.t}/ran`, 'utf8') : ''), live: (f = 'app.js', b = 'main') => k.sh(`git --git-dir=../o.git show ${b}:${f}`).out,
    pre: (tool_name, tool_input, x = {}) => { const all = both('PreToolUse', { tool_name, tool_input, tool_use_id: `c${++calls}`, ...x }), no = all.find(r => r.permissionDecision === 'deny'); return { id: `c${calls}`, no: no?.permissionDecisionReason || '', allow: all.some(r => r.permissionDecision === 'allow'), input: all.find(r => r.updatedInput)?.updatedInput || tool_input } },
    bash: (command, x) => { const p = o.pre('Bash', { command }, x); if (p.no) return p; const r = spawnSync('/bin/zsh', ['-c', p.input.command], { cwd: k.repo, env: { ...e, CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 's1' }, encoding: 'utf8' }); const post = both(r.status ? 'PostToolUseFailure' : 'PostToolUse', { tool_name: 'Bash', tool_input: p.input, tool_use_id: p.id, tool_response: r.stdout + r.stderr }); return { ...p, code: r.status, out: r.stdout + r.stderr, post: post.map(y => y.additionalContext || '').join('\n') } },
    // The menu as the refusal asks for it, and what the user picks.
    menu: (m, pick = 'Yes', { description = `The new page, for everybody who visits the site ${(m.match(/[\w.]+@[\w.]+/g) || []).join(' ')} ${m.match(/the title: ([^\n]+?)\. Nothing/)?.[1] || ''}`, before = () => {} } = {}) => {
      const question = m.match(/Question: (.+)/)?.[1], header = m.match(/Header: (.+)/)?.[1], labels = [...(m.match(/Options: (.+)/)?.[1] || '').matchAll(/"([^"]+)"/g)].map(x => x[1]); assert.ok(question && header, `no question in: ${m}`)
      const p = o.pre('AskUserQuestion', { questions: [{ question, header, options: labels.map(label => ({ label, description })) }] }); if (p.no) return p.no
      before(); return o.answer(p.id, { [question]: labels.find(l => l.startsWith(pick)) || pick })
    },
    answer: (id, answers) => both('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: {}, tool_use_id: id, tool_response: { answers } }).map(r => r.additionalContext || '').join('\n'),
    set: answers => { const p = o.pre('AskUserQuestion', { questions: Object.keys(answers).map(question => ({ question, header: 'x', options: [] })) }); assert.equal(p.no, ''); return o.answer(p.id, answers) },
    commit: (f = 'app.js', s = `let a = ${++calls}\n`) => { k.write(f, s); k.sh('git add -A && git commit -qm work'); return s },
    rules: x => { const f = `${k.t}/.claude/settings.json`; if (x) fs.writeFileSync(f, JSON.stringify(x)); return JSON.parse(fs.readFileSync(f, 'utf8')) },
  }
  return o
}
const yes = (o, cmd) => { const r = o.bash(cmd); assert.match(r.no, /Question:/, `${cmd} did not ask`); assert.match(o.menu(r.no), /said yes/); return o.bash(cmd) }

test('a push to the live branch waits for the yes, which counts for that commit only', c, () => {
  const o = site(), a = o.commit(), was = o.live(), r = o.bash('git push'); assert.match(r.no, /Question: Publish repo now\?/); assert.equal(o.live(), was)
  assert.match(o.menu(r.no), /said yes/); const b = o.commit(); const again = o.bash('git push'); assert.match(again.no, /Question/); assert.equal(o.live(), was)
  o.menu(again.no); const ok = o.bash('git push'); assert.equal(ok.no, ''); assert.equal(ok.code, 0, ok.out); assert.equal(o.live(), b); assert.notEqual(a, b); assert.match(ok.post, /really works/)
  o.commit('app.js', a); assert.match(o.bash('git push').no, /Question/) // the next one is asked again
})
test('the same files in another commit, and a remote that moved on, need a new yes', c, () => {
  const o = site(); o.commit(); o.menu(o.bash('git push').no); o.k.sh('git commit -q --amend -m other'); assert.match(o.bash('git push').no, /Question/)
  const p = site(); p.commit('a.js'); p.commit('b.js'); const m = p.bash('git push').no; p.menu(m); const ready = p.pre('Bash', { command: 'git push' }); assert.equal(ready.no, '')
  p.k.sh('git push -q origin HEAD~1:main'); const late = p.k.agent(ready.input.command); assert.notEqual(late.code, 0); assert.ok(!p.k.sh('git --git-dir=../o.git show main:b.js').out.includes('let'))
})
test('a branch that goes on after the check does not take its new commits along', c, () => {
  const o = site(), a = o.commit(); o.menu(o.bash('git push').no); const p = o.pre('Bash', { command: 'git push' }); o.commit(); assert.equal(o.k.agent(p.input.command).code, 0); assert.equal(o.live(), a)
})
test('work branches, trial runs and reading ask nothing', c, () => {
  const o = site(); o.k.sh('git switch -qc idea'); o.commit(); for (const x of ['git push -u origin idea', 'git push --dry-run origin main', 'git status', 'vercel', 'vercel ls', 'wrangler deploy --dry-run', 'wrangler pages deploy out --branch idea', 'gh pr list', 'resend domains list', 'stripe refunds create --charge ch_1', 'git commit --allow-empty -m "push and deploy --prod"', 'echo "vercel --prod"']) assert.equal(o.bash(x).no, '', x)
  o.commit(); assert.equal(o.bash('git push').no, ''); for (const [t, i] of [['mcp__claude_ai_Gmail__create_draft', mail], ['mcp__claude_ai_Gmail__search_threads', { q: 'send' }], ['mcp__stripe__list_refunds', {}], ['mcp__github__create_pull_request', { title: 'x' }]]) assert.equal(o.pre(t, i).no, '', t)
})
test('a branch that was there before, with any name, asks; so does the first branch of an empty remote', c, () => {
  const o = site(); o.k.sh('git push -q origin main:site && git fetch -q'); o.commit(); assert.match(o.bash('git push origin main:site').no, /Question/)
  const n = site({ bare: true }); n.k.sh('git switch -qc app'); assert.match(n.bash('git push -u origin app').no, /Question/); assert.match(o.bash('git push origin main:refs/tags/v1').no, /Question/)
})
test('only one thing goes out per command', c, () => {
  const o = site(); o.commit(); o.k.sh('git tag v2'); for (const x of ['git push && touch ok', 'git push --all', 'git push origin main v2', 'vercel --prod; touch done', 'for i in 1 2; do resend emails send --to a@b.co; done', 'stripe refunds create --live --charge a && stripe refunds create --live --charge b', 'echo hi | mail a@b.co']) { const r = o.bash(x); assert.match(r.no, /of its own|one at a time/, x); assert.ok(!/Question:/.test(r.no), x) }
  assert.equal(o.ran(), ''); assert.match(o.bash(`cd ${o.k.repo} && git push`).no, /Question/)
})
test('deployments, messages and money wait, however they are started, and one yes is one call', c, () => {
  const o = site()
  for (const [x, q] of [['vercel --prod', /Put repo online now/], ['npx -y vercel@latest deploy --prod', /Put/], ['env A=1 timeout 60 wrangler deploy', /Put/], [`${o.bin}/wrangler pages deploy out`, /Put/], ['npm run deploy', /Put/], ['envchain resend resend emails send --to a@b.co', /Send this now/], ['stripe refunds create --live --charge ch_1', /real money/], ['curl -X POST https://api.resend.com/emails -d @m.json', /Send/], ['curl https://api.stripe.com/v1/refunds -d charge=ch_1', /real money/], ['bash -c "vercel --prod"', /Put/]]) assert.match(o.bash(x).no, q, x)
  assert.equal(o.ran(), ''); yes(o, 'vercel --prod'); assert.equal(o.ran(), 'vercel --prod\n'); assert.match(o.bash('vercel --prod').no, /Question/)
  for (const [t, i, q] of [[MAIL, mail, /Send/], ['mcp__x__post_tweet', { text: 'a' }, /Send/], ['mcp__stripe__create_refund', { amount: 5 }, /money/], ['mcp__meta__update_campaign', { status: 'ACTIVE' }, /money/]]) { const r = o.pre(t, i); assert.match(r.no, q, t); o.menu(r.no); assert.ok(o.pre(t, i).allow, t); assert.match(o.pre(t, i).no, /Question/, t) }
})
test('a yes to a deployment or a message ends when what it holds changes', c, () => {
  const o = site(); o.k.write('.gitignore', 'dist\n'); o.k.write('dist/i.html', 'a'); o.menu(o.bash('wrangler deploy').no); o.k.write('dist/i.html', 'b'); assert.match(o.bash('wrangler deploy').no, /Question/)
  o.k.write('m.json', '{"to":"a@b.co"}'); const s = 'curl -X POST https://api.resend.com/emails -d @m.json'; o.menu(o.bash(s).no); o.k.write('m.json', '{"to":"all@b.co"}'); assert.match(o.bash(s).no, /Question/)
  const send = ['mcp__gmail__send_draft', { id: 'd1' }]; o.menu(o.pre(...send).no); assert.equal(o.pre('mcp__gmail__update_draft', { id: 'd1', body: 'other' }).no, ''); assert.match(o.pre(...send).no, /Question/)
})
test('only the answer in the menu of that very question counts', c, () => {
  const o = site(), a = [MAIL, mail], b = [MAIL, { ...mail, to: ['all@shop.com'] }], first = o.pre(...a).no, second = o.pre(...b).no
  assert.match(o.menu(first), /question is no longer open|Header/); o.menu(second); assert.match(o.pre(...a).no, /Question/); const m = o.pre(...a).no
  const q = m.match(/Question: (.+)/)[1]; assert.match(o.pre('AskUserQuestion', { questions: [], answers: { [q]: 'Yes, send it' } }).no, /come from the user/); o.answer('c-other', { [q]: 'Yes, send it' }); assert.match(o.pre(...a).no, /Question/)
  assert.match(o.menu(o.pre(...a).no, 'Yes', { description: '' }), /description/); o.menu(o.pre(...a).no, 'Not now'); assert.match(o.pre(...a).no, /Question/); o.menu(o.pre(...a).no, 'whatever'); assert.match(o.pre(...a).no, /Question/)
  const slow = o.pre(...a).no; assert.ok(!/said yes/.test(o.menu(slow, 'Yes', { before: () => o.pre(MAIL, { ...mail, body: 'third' }) }))); assert.match(o.pre(MAIL, { ...mail, body: 'third' }).no, /Question/)
})
test('ten calls at once use one yes', c, async () => { for (let round = 0; round < 6; round++) {
  const o = site(); o.menu(o.pre(MAIL, mail).no); const input = JSON.stringify({ session_id: 's1', cwd: o.k.repo, hook_event_name: 'PreToolUse', tool_name: MAIL, tool_input: mail, tool_use_id: 'x' })
  const all = await Promise.all(Array.from({ length: 10 }, () => new Promise(done => { const p = spawn('bash', [`${HOOKS}/ask-first`], { cwd: o.k.repo, env: o.e }); let s = ''; p.stdout.on('data', d => { s += d }); p.on('close', () => done(s)); p.stdin.end(input) }))); assert.equal(all.filter(s => /"allow"/.test(s)).length, 1)
} })
test('publishing by itself starts after the first yes, and only for what nobody notices', c, () => {
  const o = site(); o.rules({ theme: 'x', permissions: { ask: [RULE, 'Bash(rm *)'] } }); o.set({ [AUTO]: 'Yes, publish it (Recommended)' }); assert.deepEqual(o.rules(), { theme: 'x', permissions: { ask: ['Bash(rm *)'] } })
  o.commit('a.test.js'); yes(o, 'git push'); o.commit('b.test.js'); const r = o.bash('git push'); assert.equal(r.no, ''); assert.ok(r.allow); assert.equal(r.code, 0); o.commit('page.html'); assert.match(o.bash('git push').no, /Question/)
  const n = site(); n.rules({ permissions: { ask: [RULE] } }); n.set({ [AUTO]: 'No, ask me every time' }); assert.deepEqual(n.rules().permissions.ask, []); n.commit('a.test.js'); yes(n, 'git push'); n.commit('b.test.js'); yes(n, 'git push'); n.k.sh('git switch -qc idea'); yes(n, 'git push -u origin idea')
})
test('"Site changes" covers a known place, by push and by deployment, never messages or money', c, () => {
  const o = site(); o.set({ [WHAT]: 'Site changes', [WHERE]: `Only in ${o.k.repo}` }); o.commit(); yes(o, 'git push'); const s = o.commit(); assert.equal(o.bash('git push').no, ''); assert.equal(o.live(), s)
  o.k.write('.vercel/project.json', '{"projectId":"p1","orgId":"o1"}'); yes(o, 'vercel --prod'); assert.ok(o.bash('vercel --prod').allow); o.k.write('.vercel/project.json', '{"projectId":"p2","orgId":"o1"}'); assert.match(o.bash('vercel --prod').no, /Question/)
  yes(o, 'railway up'); assert.match(o.bash('railway up').no, /Question/) // nothing says where it goes
  assert.match(o.pre(MAIL, mail).no, /Question/); assert.match(o.bash('stripe refunds create --live --charge a').no, /Question/); o.k.sh('git init -q --bare -b main ../p.git && git remote add two ../p.git'); assert.match(o.bash('git push two main').no, /Question/)
  o.set({ [WHAT]: 'Nothing, keep asking', [WHERE]: 'In all my projects' }); o.commit(); assert.match(o.bash('git push').no, /Question/)
})
test('settings change only with the exact answers, and nobody writes them by hand', c, () => {
  const o = site(); o.set({ [WHAT]: 'Site changes' }); o.set({ [WHAT]: 'Everything', [WHERE]: 'In all my projects' }); o.set({ [WHAT]: 'Site changes', [WHERE]: 'Only in /nowhere' }); o.commit(); yes(o, 'git push'); o.commit(); assert.match(o.bash('git push').no, /Question/)
  const f = `${o.k.t}/.ultrapowers/pair/outward/publish.json`; for (const x of [`echo {} > ${f}`, `rm -rf ${o.k.home}/outward`]) assert.match(o.bash(x.replace(f, `${o.k.home}/outward/publish.json`)).no, /own answers/, x); assert.match(o.pre('Write', { file_path: `${o.k.home}/outward/publish.json`, content: '{}' }).no, /own answers/)
  assert.match(o.bash('cd ~/.ultrapowers/pair && echo {} > outward/publish.json').no, /own answers/)
  for (const x of ['tail -5 ~/.ultrapowers/pair/log.md; python3 -c "print(1)" ~/.ultrapowers/pair/log.md', 'echo a > notes.txt; ls ~/.ultrapowers/pair/wanted', 'node ~/.ultrapowers/pair/x.mjs; cat pair/outward.mjs']) assert.ok(!o.pre('Bash', { command: x }).no, x) // everything else pair keeps
})
test('merging a pull request asks about the exact commit, and its branch is a place of its own', c, () => {
  const o = site(), pr = (n, base, oid) => fs.writeFileSync(`${o.k.t}/pr.json`, JSON.stringify({ number: n, baseRefName: base, headRefOid: oid.repeat(40), url: `https://github.com/a/b/pull/${n}` }))
  pr(1, 'main', 'a'); o.menu(o.bash('gh pr merge 1 --squash').no); pr(1, 'main', 'b'); assert.match(yes(o, 'gh pr merge 1 --squash') && o.ran(), new RegExp(`--match-head-commit ${'b'.repeat(40)}`)); o.set({ [WHAT]: 'Site changes', [WHERE]: 'In all my projects' }); pr(2, 'main', 'c'); assert.ok(o.bash('gh pr merge 2 --squash').allow); pr(3, 'live', 'd'); assert.match(o.bash('gh pr merge 3').no, /Question/)
})
test('hooks of the user run only on the push they said yes to', c, () => {
  const o = site(); fs.mkdirSync(`${o.k.t}/own`); fs.writeFileSync(`${o.k.t}/own/pre-push`, `#!/bin/sh\necho up >> ${o.k.t}/up\n`, { mode: 0o755 }); o.k.sh(`git config core.hooksPath ${o.k.t}/own`); o.commit(); const r = o.bash('git push'); assert.ok(!fs.existsSync(`${o.k.t}/up`)); o.menu(r.no); assert.equal(o.bash('git push').code, 0); assert.equal(fs.readFileSync(`${o.k.t}/up`, 'utf8'), 'up\n')
})
test('a run without a user in front stays as it was', c, () => { const o = site({ env: { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' } }); o.commit(); assert.equal(o.bash('git push').code, 0); assert.equal(o.pre(MAIL, mail).no, '') })
test('with Codex the question comes after the check, once, and stays out of what Codex reads', c, () => {
  const o = site({ codex: true }), s = 'let a = 2\n'; o.k.say('change it'); fs.mkdirSync(`${o.k.repo}/.git/hooks`, { recursive: true }); o.k.edit('app.js', s); o.k.sh('git add -A && git commit -qm x'); const r = o.bash('git push'); assert.equal(r.no, ''); assert.notEqual(r.code, 0); assert.match(r.post, /approved for push/); assert.notEqual(o.live(), s)
  const q = o.bash('git push'); assert.match(q.no, /Question/); o.menu(q.no, 'Yes', { description: 'HUSH for the customers' }); assert.equal(o.bash('git push').code, 0); assert.equal(o.live(), s)
  o.k.edit('app.js', 'let a = 3\n'); o.k.stop(); assert.ok(!/HUSH|Publish repo now/.test(fs.readFileSync(`${o.k.t}/last-prompt`, 'utf8')))
})
test('with Codex, what it does not read is asked about too', c, () => {
  const o = site({ codex: true }); o.k.say('add the film'); o.k.write('film.mp4', 'x'); o.k.sh('git add -A && git commit -qm film'); assert.match(o.bash('git push').no, /Question/); assert.match(o.live('film.mp4'), /fatal/)
})
test('"noticed: no" counts for the whole change that was read, and never for a film', c, () => {
  const o = site({ codex: true }), go = f => { o.k.say('x'); o.k.edit(f, `let z = ${++calls}\n`); o.k.sh('git add -A && git commit -qm x'); let r = o.bash('git push'); if (/approved for push/.test(r.post || '')) r = o.bash('git push'); return r }
  o.set({ [AUTO]: 'Yes, publish it (Recommended)' }); fs.writeFileSync(`${o.k.t}/noticed`, 'no'); const one = go('app.js'); assert.match(one.no, /Question/); o.menu(one.no); assert.equal(o.bash('git push').code, 0); assert.equal(go('app.js').code, 0)
  o.k.write('film.mp4', 'x'); assert.match(go('app.js').no, /Question/); const p = site({ codex: true }); p.set({ [AUTO]: 'Yes, publish it (Recommended)' }); p.k.say('x'); p.k.edit('app.js', 'let q = 1\n'); p.k.sh('git add -A && git commit -qm x'); p.bash('git push'); p.menu(p.bash('git push').no); p.bash('git push'); p.k.say('y'); p.k.edit('app.js', 'let q = 2\n'); p.k.sh('git add -A && git commit -qm x'); p.bash('git push'); assert.match(p.bash('git push').no, /Question/)
})
test('with Codex and hooks of the user, the check, the question and the push come in that order', c, () => {
  const o = site({ codex: true }); fs.mkdirSync(`${o.k.t}/own`); fs.writeFileSync(`${o.k.t}/own/pre-push`, `#!/bin/sh\necho up >> ${o.k.t}/up\n`, { mode: 0o755 }); o.k.sh(`git config core.hooksPath ${o.k.t}/own`); o.k.say('x'); o.k.edit('app.js', 'let a = 2\n'); o.k.sh('git add -A && git commit -qm x')
  const r = o.bash('git push'); assert.match(r.no, /approved/); assert.ok(!fs.existsSync(`${o.k.t}/up`)); o.menu(o.bash('git push').no); assert.equal(o.bash('git push').code, 0); assert.equal(o.live(), 'let a = 2\n')
})
test('an earlier push hook of the user runs after the check', c, () => {
  const o = site({ codex: true }); fs.writeFileSync(`${o.k.repo}/.git/hooks/pre-push`, `#!/bin/sh\necho up >> ${o.k.t}/up\n`, { mode: 0o755 }); o.k.say('x'); o.k.edit('app.js', 'let a = 2\n'); o.k.sh('git add -A && git commit -qm x'); o.bash('git push'); assert.ok(!fs.existsSync(`${o.k.t}/up`)); o.menu(o.bash('git push').no); assert.equal(o.bash('git push').code, 0); assert.equal(fs.readFileSync(`${o.k.t}/up`, 'utf8'), 'up\n')
})
test('with Codex a direct deployment is read first, all of it', c, () => {
  const o = site({ codex: true }); o.k.say('x'); o.k.edit('app.js', 'BUG\n'); assert.match(o.bash('vercel --prod').no, /commit/i); o.k.sh('git add -A && git commit -qm x'); const r = o.bash('vercel --prod'); assert.ok(!/Question: Put/.test(r.no)); assert.match(r.no, /problems/); o.k.edit('app.js', 'let a = 5\n'); o.k.sh('git add -A && git commit -qm y'); yes(o, 'vercel --prod'); assert.equal(o.ran(), 'vercel --prod\n')
  o.k.user(`echo 'BUG' > user.js && git add -A && git commit -qm mine`); assert.ok(!/Question: Put/.test(o.bash('vercel --prod').no))
})
test('with Pair off, or an older installation in charge, the question still comes', c, () => {
  const o = site({ codex: true }); o.k.say('pair off'); o.commit(); assert.match(o.bash('git push').no, /Question/)
  const p = site({ codex: true }); fs.writeFileSync(`${p.k.t}/policy.json`, '{}'); p.e.PAIR_POLICY = `${p.k.t}/policy.json`; p.commit(); assert.match(p.bash('git push').no, /Question/)
})
test('no key or password reaches the records or the menu', c, () => {
  const o = site(); o.k.sh('git remote set-url --push origin "https://ana:TOPSECRET@example.invalid/x.git"'); const all = [o.bash(`curl https://api.resend.com/emails -H "Authorization: Bearer re_TOPSECRET" -d x=1`).no, o.pre(MAIL, { ...mail, subject: 'sk_live_TOPSECRET' }).no].join('\n'); assert.ok(/Question/.test(all) && !all.includes('TOPSECRET')); o.commit(); o.bash('git push')
  const r = spawnSync('grep', ['-rl', 'TOPSECRET', `${o.k.home}`], { encoding: 'utf8' }); assert.equal(r.stdout, '')
})
test('after "Not now" nobody brings it up again', c, () => {
  const o = site({ codex: true }); o.k.say('x'); o.k.edit('app.js', 'let a = 2\n'); o.k.sh('git add -A && git commit -qm x'); o.bash('git push'); assert.match(o.k.say('and now?')?.hookSpecificOutput?.additionalContext || '', /not published/); o.menu(o.bash('git push').no, 'Not now'); assert.ok(!/not published/.test(JSON.stringify(o.k.say('something else') || '')))
})
test('a push hook from an earlier version is renewed, and the one of the user stays', c, () => {
  const o = site({ codex: true }), f = `${o.k.repo}/.git/hooks/pre-push`; fs.writeFileSync(f, '#!/bin/sh\n# ultrapowers pair\necho OLD\n', { mode: 0o755 }); fs.writeFileSync(`${f}.before-pair`, '#!/bin/sh\necho MINE\n', { mode: 0o755 }); o.k.say('x'); o.k.edit('app.js', 'let a = 2\n')
  const now = fs.readFileSync(f, 'utf8'); assert.ok(!now.includes('OLD')); assert.ok(now.indexOf('git-hook pre-push') < now.indexOf('before-pair" "$@"')); assert.match(fs.readFileSync(`${f}.before-pair`, 'utf8'), /MINE/)
})
test('when no check is left, the refused push says that the user decides', c, () => {
  const o = site({ codex: true }); o.k.say('x'); for (let i = 0; i < 3; i++) { o.k.edit('app.js', `BUG ${i}\n`); o.k.sh('git add -A && git commit -qm x'); o.k.stop() } const r = o.bash('git push'); assert.match(r.out, /the user decides/); assert.ok(!/starts now by itself/.test(r.out))
})
test('a second setup does not bring back the question the user ended', c, () => {
  const o = site(), S = path.resolve(import.meta.dirname, '../../skills/productivity/claude-code-setup'), setup = () => spawnSync(process.execPath, [`${S}/scripts/merge-settings.mjs`, `${S}/assets/settings-defaults.json`, `${o.k.t}/.claude/settings.json`], { env: o.e, encoding: 'utf8' })
  o.rules({}); setup(); assert.ok(o.rules().permissions.ask.includes(RULE)); o.set({ [AUTO]: 'No, ask me every time' }); assert.ok(!o.rules().permissions.ask.includes(RULE)); setup(); assert.ok(!o.rules().permissions.ask.includes(RULE))
})
test('the written instructions publish once, at the end, up to the live result', c, () => {
  const read = f => fs.readFileSync(path.resolve(import.meta.dirname, '../../skills', f), 'utf8'), ask = read('core/no-permission-asks/SKILL.md'); assert.match(read('flow/implement/SKILL.md'), /Never publish between tickets/); assert.match(read('flow/review/SKILL.md'), /all the way to the live result/); for (const x of [WHAT, WHERE, 'Site changes', 'Nothing, keep asking', 'In all my projects']) assert.ok(ask.includes(`"${x}"`), x)
})
test('what only prints the result may follow; what could change it may not come along', c, () => {
  const o = site(); o.commit(); for (const x of ['git push 2>&1 | tail -3', 'git push; echo done', 'B=main; git push origin $B']) assert.match(o.pre('Bash', { command: x }).no, /Question:/, x)
  for (const x of ['git push; echo x > app.js', 'git push | tee log', 'echo a; git push', 'git commit -qam z && git push', 'git push; echo $(git push origin main:other)', 'git push | cat && npx vercel --prod', 'git push & tail -1 app.js']) assert.match(o.pre('Bash', { command: x }).no, /Nothing went out/, x)
  const live = yes(o, 'git push 2>&1 | tail -3'); assert.equal(live.code, 0); assert.match(live.post, /really works/); assert.match(yes(o, 'npx vercel --prod 2>&1 | tail -20').post, /really works/); assert.equal(o.ran(), 'npx vercel --prod\n')
  o.k.sh('git checkout -qb feature'); assert.equal(o.bash('git push -u origin feature 2>&1 | tail -5').code, 0)
})
test('a call that cannot be checked does not go out', c, () => {
  const o = site(); fs.mkdirSync(`${o.k.home}/outward`, { recursive: true }); fs.writeFileSync(`${o.k.home}/outward/ask`, 'not a folder'); assert.match(o.pre('Bash', { command: 'npx vercel --prod' }).no, /could not be checked/); assert.equal(o.ran(), '')
})
// ---- from the first reading
const add = (o, f, x) => fs.writeFileSync(`${o.bin}/${f}`, x, { mode: 0o755 })
test('a yes covers the values behind variables, and a value nobody can read is refused', c, () => {
  const o = site(), x = 'stripe refunds create --live --charge "$CHARGE"'; assert.match(o.bash(x).no, /no variables/); o.e.CHARGE = 'ch_1'; o.menu(o.bash(x).no); o.e.CHARGE = 'ch_2'; assert.match(o.bash(x).no, /Question/); assert.equal(o.ran(), '')
  assert.match(o.bash('resend emails send --to a@b.co --text "$(cat m.txt)"').no, /no variables/); assert.match(o.bash("resend emails send --to a@b.co --text 'costs $FIVE'").no, /Question/)
  assert.match(o.bash('curl https://api.resend.com/emails -H "Authorization: Bearer $RESEND_API_KEY" -d @m.json').no, /Question/)
})
test('keys may be loaded from .env in the same command, and belong to what was approved', c, () => {
  const o = site(); o.k.write('.env', 'RESEND_API_KEY=a\nTO=a@b.co\n'); const x = 'set -a; source .env; set +a; resend emails send --to "$TO"'; yes(o, x); assert.match(o.ran(), /--to a@b.co/); o.menu(o.bash(x).no); o.k.write('.env', 'RESEND_API_KEY=a\nTO=all@b.co\n'); assert.match(o.bash(x).no, /Question/)
  assert.match(o.bash('source ./other.sh; resend emails send --to a@b.co').no, /of its own/)
})
test('more ways to move money and to go live are seen', c, () => {
  const o = site(); for (const [x, q] of [['curl -X POST https://api.stripe.com/v1/invoices/in_1/pay', /money/], ['vercel --target production', /Put/], ['vercel --target=production', /Put/], ['vercel promote dpl_1', /Put/], ['wrangler pages deploy out --branch=live', /Put/], ['netlify deploy -p', /Put/]]) assert.match(o.bash(x).no, q, x)
  for (const [t, i, q] of [['mcp__stripe__create_transfer', { amount: 1 }, /money/], ['mcp__vercel__deploy_to_vercel', {}, /Put/]]) assert.match(o.pre(t, i).no, q, t)
  for (const x of ['vercel --prod --help', 'gh pr merge --help', 'git push --help', 'wrangler pages deploy out --branch=idea']) assert.equal(o.pre('Bash', { command: x }).no, '', x); assert.equal(o.pre('mcp__github__transfer_issue', {}).no, '')
})
test('a push named through other options, or in a folder that cannot be read, does not slip through', c, () => {
  const o = site(); o.commit(); const was = o.live(); for (const x of ['git --git-dir .git push origin main', 'git --git-dir .git --work-tree . push origin main', 'GIT_DIR=.git git push origin main', `git -C ${o.k.t} push`]) assert.match(o.bash(x).no, /Nothing went out/, x); assert.equal(o.live(), was)
})
test('one yes is one push; a push that failed may be tried again', c, () => {
  const o = site(); o.commit(); o.menu(o.bash('git push').no); const p = [1, 2].map(() => o.pre('Bash', { command: 'git push' })); assert.equal(p.filter(r => r.allow).length, 1)
  const q = site(); q.commit(); q.menu(q.bash('git push').no); fs.renameSync(`${q.k.t}/o.git`, `${q.k.t}/away`); const no = q.pre('Bash', { command: 'git push' }); assert.match(no.no, /did not work/); fs.renameSync(`${q.k.t}/away`, `${q.k.t}/o.git`)
  fs.mkdirSync(`${q.k.t}/o.git/hooks`, { recursive: true }); fs.writeFileSync(`${q.k.t}/o.git/hooks/pre-receive`, '#!/bin/sh\nexit 1\n', { mode: 0o755 }); assert.notEqual(q.bash('git push').code, 0); fs.rmSync(`${q.k.t}/o.git/hooks/pre-receive`); assert.equal(q.bash('git push').code, 0)
})
test('merging keeps the approved commit whatever stands around it, and only that way', c, () => {
  const o = site(), oid = 'b'.repeat(40); add(o, 'gh', `#!/bin/sh\ncase "$*" in *"pr view"*) echo "$@" >> ${o.k.t}/asked; cat ${o.k.t}/pr.json;; *) echo gh "$@" >> ${o.k.t}/ran;; esac\n`); fs.writeFileSync(`${o.k.t}/pr.json`, JSON.stringify({ number: 7, baseRefName: 'main', headRefOid: oid, headRefName: 'idea', url: 'https://github.com/a/b/pull/7' }))
  yes(o, 'gh pr merge --squash -t "New page" 7 | tail -3'); assert.match(o.ran(), new RegExp(`^gh pr merge https://github.com/a/b/pull/7 --squash -t New page --match-head-commit ${oid}\n$`)); assert.match(fs.readFileSync(`${o.k.t}/asked`, 'utf8'), /pr view 7 /)
  assert.match(o.bash('gh pr merge 7 --auto').no, /later/); assert.match(o.pre('mcp__github__merge_pull_request', { pull_number: 7 }).no, /gh pr merge/)
})
test('with Codex, a pull request nobody read is read before the question', c, () => {
  const o = site({ codex: true }); o.k.say('x'); o.k.user('git remote set-url origin https://github.com/a/b.git; git switch -qc idea && echo BUG > app.js && git commit -qam x && git switch -q main'); const oid = o.k.sh('git rev-parse idea').out.trim()
  fs.writeFileSync(`${o.k.t}/pr.json`, JSON.stringify({ number: 7, baseRefName: 'main', headRefOid: oid, headRefName: 'idea', url: 'https://github.com/a/b/pull/7' })); const r = o.bash('gh pr merge 7'); assert.match(r.no, /problems/); assert.ok(!/Question: Publish/.test(r.no))
})
test('with Codex, a branch that is online unread is still read before it is deployed', c, () => {
  const o = site({ codex: true }); o.k.say('x'); o.k.user('git switch -qc idea && echo BUG > app.js && git commit -qam x && git push -qu origin idea'); const r = o.bash('vercel --prod'); assert.match(r.no, /problems/); assert.equal(o.ran(), '')
})
test('a place is known by its account and project, not by the rest of its settings', c, () => {
  const o = site(), w = (d, x = '') => o.k.write('wrangler.toml', `account_id = "a1"\nname = "shop"\ncompatibility_date = "${d}"\n${x}`); o.set({ [WHAT]: 'Site changes', [WHERE]: 'In all my projects' })
  w('2026-01-01'); yes(o, 'wrangler deploy'); w('2026-02-02'); assert.ok(o.bash('wrangler deploy').allow); o.k.write('wrangler.toml', 'account_id = "a2"\nname = "shop"\n'); assert.match(o.bash('wrangler deploy').no, /Question/)
  o.k.write('.vercel/project.json', '{}'); yes(o, 'vercel --prod'); assert.match(o.bash('vercel --prod').no, /Question/); o.k.write('.vercel/project.json', '{"projectId":"p1","orgId":"o1"}'); o.k.write('sub/a.txt', 'x'); yes(o, 'vercel sub --prod'); assert.match(o.bash('vercel sub --prod').no, /Question/)
  o.k.write('wrangler.toml', 'account_id = "a2"\n'); yes(o, 'wrangler deploy'); assert.match(o.bash('wrangler deploy').no, /Question/); yes(o, 'vercel --prod'); assert.match(o.bash('VERCEL_PROJECT_ID=p9 vercel --prod').no, /Question/)
})
test('what a running preview writes does not end a yes', c, () => {
  const o = site(); o.k.write('.next/cache/a', '1'); o.menu(o.bash('vercel --prod').no); o.k.write('.next/cache/a', '2'); o.k.write('.next/dev/b', '2'); assert.ok(o.bash('vercel --prod').allow)
})
test('a message is tied to its folder, its attachments and the people named in the menu', c, () => {
  const o = site(), a = [MAIL, { ...mail, attachments: ['report.pdf', 'shots'] }]; o.k.write('report.pdf', '1'); o.k.write('shots/1.png', '1'); o.menu(o.pre(...a).no); o.k.write('report.pdf', '2'); assert.match(o.pre(...a).no, /Question/); o.menu(o.pre(...a).no); o.k.write('shots/1.png', '2'); assert.match(o.pre(...a).no, /Question/)
  o.menu(o.pre(...a).no); assert.match(o.pre(...a, { cwd: o.k.t }).no, /Question/); o.pre(...a)
  const m = o.pre(...a).no; assert.match(m, /ana@shop\.com/); assert.match(m, /News/); assert.match(o.menu(m, 'Yes', { description: 'The new page for all visitors of the site' }), /ana@shop\.com|who gets it/)
  const many = o.pre(MAIL, { ...mail, to: ['a@b.co', 'b@b.co', 'c@b.co', 'd@b.co'] }).no; assert.match(o.menu(many, 'Yes', { description: 'The news, to all the customers' }), /4/); assert.match(o.menu(many, 'Yes', { description: 'News, to 4 customers' }), /said yes/)
})
test('a draft that changes while the menu is open ends the question, also the very first time', c, () => {
  const o = site(), send = ['mcp__gmail__send_draft', { id: 'd1' }]; assert.ok(!/said yes/.test(o.menu(o.pre(...send).no, 'Yes', { before: () => o.pre('mcp__gmail__update_draft', { id: 'd1', body: 'other' }) }))); assert.match(o.pre(...send).no, /Question/)
})
test('each question has a code of its own, also for the same call', c, () => { const o = site(), a = o.pre(MAIL, mail).no, b = o.pre(MAIL, mail).no, h = m => m.match(/Header: (.+)/)[1]; assert.notEqual(h(a), h(b)); assert.ok(h(a).length <= 12); assert.match(o.menu(a), /no longer open/) })
test('settings need a menu that was open, and the hooks are not run by hand', c, () => {
  const o = site(), f = `${o.k.home}/outward/publish.json`; o.answer('nobody', { [WHAT]: 'Site changes', [WHERE]: 'In all my projects' }); assert.ok(!fs.existsSync(f))
  for (const x of ['node pair/pair.mjs outward < a.json', 'bash hooks/ask-first < a.json', 'hooks/run-hook.cmd ask-first < a.json']) assert.match(o.bash(x).no, /own answers/, x)
  o.set({ [AUTO]: 'No, ask me every time' }); assert.match(o.pre('Bash', { command: 'echo {} > publish.json' }, { cwd: `${o.k.home}/outward` }).no, /own answers/); assert.match(o.bash(`cd ${o.k.home} && cd outward && echo {} > publish.json`).no, /own answers/)
})
test('the app and the plugin never both ask: the first push settles it once', c, () => {
  const o = site({ codex: true }); o.rules({ permissions: { ask: [RULE] } }); o.k.say('x'); o.k.edit('app.js', 'let a = 2\n'); o.k.sh('git add -A && git commit -qm x'); const r = o.bash('git push'); assert.ok(r.no.includes(AUTO)); assert.ok(!/approved/.test(r.no)); o.set({ [AUTO]: 'No, ask me every time' }); assert.deepEqual(o.rules().permissions.ask, [])
  assert.match(o.bash('git push').post, /approved for push/); yes(o, 'git push'); assert.equal(o.live(), 'let a = 2\n')
})
test('"No, ask me every time" also ends an earlier "Site changes"', c, () => { const o = site(); o.set({ [WHAT]: 'Site changes', [WHERE]: 'In all my projects' }); o.commit(); yes(o, 'git push'); o.set({ [AUTO]: 'No, ask me every time' }); o.commit(); assert.match(o.bash('git push').no, /Question/) })
test('a later reading that customers will notice it takes the earlier one back', c, () => {
  const o = site({ codex: true }), ready = () => { const r = o.bash('git push'); return /approved for push/.test(r.post || '') ? o.pre('Bash', { command: 'git push' }) : r }, put = x => fs.writeFileSync(`${o.k.t}/noticed`, x); o.set({ [AUTO]: 'Yes, publish it (Recommended)' }); put('no'); o.k.say('x'); o.k.edit('app.js', 'let a = 2\n'); o.k.sh('git add -A && git commit -qm x'); o.menu(ready().no); assert.equal(o.bash('git push').code, 0)
  o.k.say('y'); o.k.edit('app.js', 'let a = 3\n'); o.k.sh('git add -A && git commit -qm x'); o.k.stop(); assert.ok(o.pre('Bash', { command: 'git push' }).allow); put('yes'); o.k.say('pair reread'); o.k.stop(); assert.match(ready().no, /Question/)
})
test('without Node the app itself asks', c, () => {
  const o = site(), bin = `${o.k.t}/plain`; fs.mkdirSync(bin); for (const n of ['bash', 'cat', 'dirname', 'uname']) fs.symlinkSync(spawnSync('/bin/sh', ['-c', `command -v ${n}`], { encoding: 'utf8' }).stdout.trim(), `${bin}/${n}`)
  const run = x => spawnSync('/bin/bash', [`${HOOKS}/ask-first`], { env: { PATH: bin, HOME: o.k.t, PAIR_NODES: '/nowhere', CLAUDE_CODE_ENTRYPOINT: 'cli' }, input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: '/', ...x }), encoding: 'utf8' }).stdout
  assert.match(run({ tool_name: MAIL, tool_input: mail }), /"permissionDecision":"ask"/); assert.match(run({ tool_name: 'Bash', tool_input: { command: 'git push' } }), /"ask"/); for (const x of ['curl https://api.stripe.com/v1/refunds -d a=1', 'gh pr merge 1', 'gh release create v1', 'stripe refunds create --live', 'twilio api:core:messages:create', 'railway up']) assert.match(run({ tool_name: 'Bash', tool_input: { command: x } }), /"ask"/, x); assert.equal(run({ tool_name: 'Bash', tool_input: { command: 'curl x' } }), '')
})
test('after a tag the live result is checked too, and a hidden failure is not called a success', c, () => { const o = site(); o.k.sh('git tag v1'); assert.match(yes(o, 'git push origin v1').post, /really works/); add(o, 'vercel', '#!/bin/sh\necho boom; exit 1\n'); const r = yes(o, 'vercel --prod | tail -3'); assert.ok(!/It went out/.test(r.post)); assert.match(r.post, /output/) })
test('the records keep no folder and nobody\'s address', c, () => { const o = site(); o.commit(); o.bash('git push'); o.menu(o.pre(MAIL, mail).no); o.pre(MAIL, { ...mail, body: 'two' }); const all = spawnSync('grep', ['-rhE', '.', `${o.k.home}/outward`, '--exclude-dir=hooks'], { encoding: 'utf8' }).stdout; assert.ok(all && !all.includes(o.k.repo) && !all.includes('ana@shop')) })
test('"Not now" to a deployment is remembered as well', c, () => { const o = site({ codex: true }); o.k.say('x'); o.k.edit('app.js', 'let a = 2\n'); o.k.sh('git add -A && git commit -qm x'); o.k.stop(); o.menu(o.bash('vercel --prod').no, 'Not now'); assert.ok(!/not published/.test(JSON.stringify(o.k.say('something else') || ''))) })
// ---- from the second reading
test('an answer without any menu id changes nothing', c, () => { const o = site(); spawnSync('bash', [`${HOOKS}/ask-first`], { cwd: o.k.repo, env: o.e, input: JSON.stringify({ session_id: 's1', cwd: o.k.repo, hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_input: {}, tool_response: { answers: { [WHAT]: 'Site changes', [WHERE]: 'In all my projects' } } }) }); assert.ok(!fs.existsSync(`${o.k.home}/outward/publish.json`)) })
test('words inside a text do not lift the question', c, () => {
  const o = site(); for (const x of ["gh release create v1 --notes 'Run it with --help for details'", "gh release create v1 --notes 'now with --draft mode'", "wrangler deploy --message 'after --dry-run it works'", 'gh release create v1 --notes --help']) assert.match(o.bash(x).no, /Question/, x); assert.equal(o.pre('Bash', { command: 'gh release create --help' }).no, '')
})
test('a long message is a message, whatever is in it', c, () => {
  const o = site(); for (const body of ['Dear customer, '.repeat(40), 'a/b ' + 'x'.repeat(300), 'ñ'.repeat(200), 'one\ntwo /' + 'y'.repeat(400)]) assert.match(o.pre(MAIL, { ...mail, body }).no, /Question/)
})
test('a merge that names another commit is refused, and one from another project is not merged from here', c, () => {
  const o = site(), put = (k, n = 'a/b') => fs.writeFileSync(`${k.t}/pr.json`, JSON.stringify({ number: 7, baseRefName: 'main', headRefOid: 'b'.repeat(40), headRefName: 'idea', url: `https://github.com/${n}/pull/7` })); put(o.k); o.set({ [WHAT]: 'Site changes', [WHERE]: 'In all my projects' }); yes(o, 'gh pr merge 7'); const was = o.ran()
  for (const x of [`gh pr merge 7 --match-head-commit ${'a'.repeat(40)}`, `gh pr merge 7 --match-head-commit=${'a'.repeat(40)}`]) assert.match(o.bash(x).no, /another version/, x); assert.equal(o.ran(), was); assert.ok(o.bash(`gh pr merge 7 --match-head-commit ${'b'.repeat(40)}`).allow)
  const p = site({ codex: true }); put(p.k, 'x/y'); p.k.say('x'); p.k.edit('app.js', 'let a = 2\n'); const m = p.bash('gh pr merge 7 -R x/y'); assert.ok(m.no && !/Question/.test(m.no)); assert.match(m.no, /folder of that project/)
})
test('files that look like leftovers belong to a deployment', c, () => { const o = site(); o.k.write('public/example.log', '1'); o.menu(o.bash('vercel --prod').no); o.k.write('public/example.log', '2'); assert.match(o.bash('vercel --prod').no, /Question/) })
test('a folder named in the command decides the place, for every host', c, () => {
  const o = site(); o.set({ [WHAT]: 'Site changes', [WHERE]: 'In all my projects' }); o.k.write('wrangler.toml', 'account_id = "a1"\nname = "shop"\n'); o.k.write('sub/a.txt', 'x'); yes(o, 'wrangler deploy --cwd sub'); assert.match(o.bash('wrangler deploy --cwd sub').no, /Question/); o.k.write('sub/wrangler.toml', 'account_id = "a1"\nname = "sub"\n'); yes(o, 'wrangler deploy --cwd sub'); assert.ok(o.bash('wrangler deploy --cwd sub').allow)
})
test('the menu names the title as well', c, () => {
  const o = site(), m = o.pre(MAIL, { ...mail, subject: 'Closed on  Friday' }).no; assert.match(o.menu(m, 'Yes', { description: 'The spring offer, to ana@shop.com' }), /title/); assert.match(o.menu(m, 'Yes', { description: 'El correo "closed on friday" para ana@shop.com' }), /said yes/)
})
test('the retry text follows what the user chose', c, () => {
  const o = site({ codex: true }), go = () => { o.k.say('x'); o.k.edit('app.js', `let a = ${++calls}\n`); o.k.sh('git add -A && git commit -qm x'); o.k.stop(); return JSON.stringify(o.k.say('and now?')) }; assert.match(go(), /question menu/); o.set({ [AUTO]: 'Yes, publish it (Recommended)' }); const t = go(); assert.match(t, /not published/); assert.ok(!/ask in a question menu whether/.test(t))
})
test('"noticed: no" was said about one version online, not about another with the same files', c, () => {
  const o = site({ codex: true }), next = s => { o.k.say('x'); o.k.edit('app.js', s); o.k.sh('git add -A && git commit -qm x') }; o.set({ [AUTO]: 'Yes, publish it (Recommended)' }); fs.writeFileSync(`${o.k.t}/noticed`, 'no'); next('let a = 2\n'); o.bash('git push'); o.menu(o.bash('git push').no); assert.equal(o.bash('git push').code, 0)
  next('let a = 3\n'); o.k.stop(); assert.ok(o.pre('Bash', { command: 'git push' }).allow); o.k.user('t=$(git rev-parse HEAD); git reset -q --hard HEAD~1 && git commit -q --allow-empty -m empty && git push -q origin HEAD:main && git reset -q --hard $t && git rebase -q origin/main'); assert.match(o.pre('Bash', { command: 'git push' }).no, /Question/)
})
// ---- left open by 2.9.0
test('an attachment with a very long path belongs to the yes too', c, () => {
  const o = site(), f = `${'a'.repeat(150)}/${'b'.repeat(150)}/report.pdf`, a = [MAIL, { ...mail, attachments: [f] }]; o.k.write(f, '1'); o.menu(o.pre(...a).no); o.k.write(f, '2'); assert.match(o.pre(...a).no, /Question/)
})
test('the answers are not written from a folder above them either', c, () => {
  const o = site(), at = (command, cwd = o.k.home) => o.pre('Bash', { command }, { cwd }).no; o.set({ [AUTO]: 'No, ask me every time' })
  for (const x of ['echo {} > outward/publish.json', 'echo {} >outward/publish.json', 'echo {} >> "outward/publish.json"', 'cp a.json outward/publish.json', 'tee outward/publish.json < a.json', 'touch outward/yes/abc', 'rm -r ./outward', 'bash -c "echo {} > outward/publish.json"', 'node x.mjs --out=outward/publish.json', 'sort -o outward/publish.json a.json', 'sort a.json -ooutward/publish.json', 'sort --output=outward/publish.json a.json', 'uniq a.json outward/publish.json', 'git diff --output=outward/publish.json', 'git -C .. diff --output=home/outward/publish.json', 'ln -s outward answers', `ln -s ${o.k.home}/outward /tmp/answers`]) assert.match(at(x), /own answers/, x)
  fs.mkdirSync(`${o.k.home}/sub`); assert.match(at('ln -s ../outward sub/answers'), /own answers/); assert.match(at('ln -s outward home/answers', o.k.t), /own answers/) // a link points from where it stands
  assert.match(at('echo {} > home/outward/publish.json', o.k.t), /own answers/)
  for (const x of ['cat outward/publish.json', 'ls outward', 'echo outward', 'touch log.md']) assert.equal(at(x), '', x); fs.mkdirSync(`${o.k.repo}/outward`); assert.equal(at('echo 1 > outward/a.txt', o.k.repo), '')
})
test('without Node, real money through Stripe is asked about by the app', c, () => {
  const o = site(), bin = `${o.k.t}/plain`; fs.mkdirSync(bin); for (const n of ['bash', 'cat', 'dirname', 'uname']) fs.symlinkSync(spawnSync('/bin/sh', ['-c', `command -v ${n}`], { encoding: 'utf8' }).stdout.trim(), `${bin}/${n}`)
  const run = command => spawnSync('/bin/bash', [`${HOOKS}/ask-first`], { env: { PATH: bin, HOME: o.k.t, PAIR_NODES: '/nowhere', CLAUDE_CODE_ENTRYPOINT: 'cli' }, input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: '/', tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8' }).stdout
  for (const x of ['stripe payment_intents capture pi_1 --live', 'stripe invoices pay in_1 -d "a=1" --live']) assert.match(run(x), /"ask"/, x); assert.equal(run('stripe payment_intents capture pi_1'), ''); for (const x of ['git push origin main', 'git push origin main -o -h']) assert.match(run(x), /"ask"/, x)
})
test('the retry text follows an answer for one project only', c, () => {
  const o = site({ codex: true }), go = () => { o.k.say('x'); o.k.edit('app.js', `let a = ${++calls}\n`); o.k.sh('git add -A && git commit -qm x'); o.k.stop(); return JSON.stringify(o.k.say('and now?')) }
  o.set({ [WHAT]: 'Site changes', [WHERE]: `Only in ${o.k.repo}` }); assert.match(go(), /run the same push once more/); assert.ok(!/ask in a question menu whether/.test(go()))
  o.set({ [WHAT]: 'Site changes', [WHERE]: 'In all my projects' }); o.set({ [WHAT]: 'Nothing, keep asking', [WHERE]: `Only in ${o.k.repo}` }); assert.match(go(), /question menu whether/)
})
test('asking for help is not publishing', c, () => {
  const o = site(); o.commit(); for (const x of ['git push -h', 'git push origin -h', 'gh pr merge -h', 'gh release create -h']) assert.equal(o.pre('Bash', { command: x }).no, '', x)
  const p = site({ codex: true }); p.k.sh('mkdir .husky && git config core.hooksPath .husky'); p.k.say('x'); p.commit(); for (const x of ['git push -h', 'git push --help', 'git push origin -h']) assert.equal(p.pre('Bash', { command: x }).no, '', x); assert.notEqual(p.pre('Bash', { command: 'git push' }).no, '')
  for (const x of ['git push origin main -o -h', 'git push origin main --push-option --help', 'gh release create v1 --notes -h', 'npm publish -h', 'resend emails send --to a@b.co -h']) assert.notEqual(o.pre('Bash', { command: x }).no, '', x)
})
test('the question about a deployment says where a preview keeps its log', c, () => { const o = site(); assert.match(o.bash('vercel --prod').no, /log outside the project/); assert.ok(!/log outside the project/.test(o.pre(MAIL, mail).no)) })
test('a program started with a key from our own store on Windows is seen as well', c, () => {
  const o = site(), by = x => o.pre('Bash', { command: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$HOME/.claude/tools/cc-secrets.ps1" ${x}` }).no
  assert.match(by('run stripe stripe refunds create --live --charge ch_1'), /real money/); assert.match(by('run resend resend emails send --to a@b.co'), /Send this now/); assert.equal(by('run stripe stripe refunds list --live'), ''); assert.equal(by('list'), '')
})
// ---- from the reading of 2.9.1
test('keys from another store can lead to another place, so each store is asked about', c, () => {
  const o = site(), win = (n, x) => `powershell.exe -File "$HOME/.claude/tools/cc-secrets.ps1" run ${n} ${x}`; add(o, 'powershell.exe', ':'); add(o, 'envchain', 'shift; exec "$@"')
  o.set({ [WHAT]: 'Site changes', [WHERE]: 'In all my projects' }); o.k.write('.vercel/project.json', '{"projectId":"p1","orgId":"o1"}')
  for (const by of [win, (n, x) => `envchain ${n} ${x}`]) { yes(o, by('first', 'vercel --prod')); assert.ok(o.bash(by('first', 'vercel --prod')).allow); assert.match(o.bash(by('second', 'vercel --prod')).no, /Question/) }
  assert.match(o.bash('vercel --prod').no, /Question/)
})
test('the answer about how to publish is for git; a deployment is asked about until "Site changes"', c, () => {
  const o = site(); o.rules({ permissions: { ask: [RULE] } }); o.k.write('.vercel/project.json', '{"projectId":"p1","orgId":"o1"}'); const first = o.bash('vercel --prod').no; assert.match(first, /Put repo online now/); assert.ok(!first.includes(AUTO))
  o.menu(first); assert.ok(o.bash('vercel --prod').allow); o.set({ [AUTO]: 'Yes, publish it (Recommended)' }); assert.match(o.bash('vercel --prod').no, /Question/); o.set({ [WHAT]: 'Site changes', [WHERE]: 'In all my projects' }); assert.ok(o.bash('vercel --prod').allow)
})
test('a command that keeps running can not send or publish; it runs in the foreground, where it is asked', c, () => {
  const o = site(); assert.match(o.pre('Monitor', { command: 'vercel deploy --prod' }).no, /foreground/); assert.equal(o.pre('Monitor', { command: 'tail -f deploy.log' }).no, '')
  const h = JSON.parse(fs.readFileSync(`${HOOKS}/hooks.json`, 'utf8')).hooks.PreToolUse.find(x => x.hooks[0].command.endsWith('ask-first')); assert.match('Monitor', new RegExp(`^(${h.matcher})$`))
})
test('a chat that only merges a checked pull request does not read what another chat is doing', c, () => {
  const o = site({ codex: true }), k = o.k, at = { session_id: 's2' }, x = { ...at, tool_name: 'Write', tool_input: { file_path: `${k.repo}/user.js`, content: 'BUG\n' } }; k.sh('git checkout -qb idea && echo 2 > new.js && git add . && git commit -qm n && git push -q origin idea && git checkout -q main && git remote set-url origin https://github.com/a/b.git'); const oid = k.sh('git rev-parse idea').out.trim()
  fs.writeFileSync(`${k.t}/pr.json`, JSON.stringify({ number: 7, baseRefName: 'main', headRefOid: oid, headRefName: 'idea', url: 'https://github.com/a/b/pull/7' })); k.hook('UserPromptSubmit', { ...at, prompt: 'x' }); k.hook('PreToolUse', x); k.write('user.js', 'BUG\n'); k.hook('PostToolUse', x); k.hook('Stop', { ...at, last_assistant_message: 'Red or blue?' })
  k.say('merge'); o.bash('gh pr merge 7'); const n = k.calls().length; assert.equal(n, 1); k.stop(); assert.equal(k.calls().length, n); assert.equal(k.hook('Stop', at).decision, 'block')
})
