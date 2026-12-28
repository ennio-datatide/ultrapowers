// What reaches other people or moves money waits for the user's yes: a push to a live branch, a deployment, a message, a payment.
// Runs for everybody, with or without Codex. It sees well-known commands and tool names; what a script does inside is left to the written instructions.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const AUTO = 'When work has passed its checks and customers will not notice it, may Claude publish it by itself?'
const WHAT = 'What may Claude publish or send without asking you first?', WHERE = 'Where does this apply?', RULE = 'Bash(git push *)'

// ---- what a call does: '' when nothing goes out
const READS = /^(get|list|search|read|find|fetch|query|describe|retrieve|view|count|check|validate|preview|lookup)$/, ACTS = /^(send|publish|post|create|update|delete|schedule|reply|forward)$/
function toolKind(tool, input) {
  const [, server = '', ...rest] = tool.split('__'), w = rest.join('_').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), has = (...x) => x.some(y => w.includes(y)), text = JSON.stringify(input)
  if (/^(ccd|claude-code)/.test(server) || READS.test(w[0]) || (READS.test(w[1]) && !ACTS.test(w[0]))) return ''
  if (has('merge') && has('pull', 'pr', 'mr', 'request')) return 'merge'
  if (has('transfer', 'transfers') && !has('issue', 'repository', 'repo', 'file', 'files', 'ownership', 'call')) return 'money'
  if (has('refund', 'refunds', 'charge', 'charges', 'payout', 'payouts', 'pay') || (has('payment', 'payments') && has('create', 'confirm', 'capture') && !has('link', 'links', 'method', 'methods')) || (has('invoice') && has('finalize', 'send'))) return 'money'
  if (has('campaign', 'campaigns', 'ad', 'ads', 'adset', 'adsets', 'adgroup', 'budget') && (has('launch', 'activate', 'enable', 'resume', 'start', 'boost') || (has('create', 'update', 'set', 'edit') && (/"\w*(status|state)"\s*:\s*"(active|enabled?)"/i.test(text) || (!has('create') && (has('budget') || /"\w*(budget|bid)\w*"\s*:/i.test(text))))))) return 'money'
  if (has('draft', 'drafts') && !has('send', 'publish')) return ''
  if (has('deploy', 'promote') || (has('deployment') && has('create', 'trigger'))) return has('preview') || /"(target|environment|env)"\s*:\s*"(prev|stag|dev|test)/i.test(text) ? '' : 'site'
  return has('send', 'publish', 'broadcast', 'tweet') || w.slice(0, 2).some(x => /^(reply|forward|post)$/.test(x)) || (has('post', 'posts', 'message') && has('create', 'add', 'submit')) || (has('schedule', 'scheduled') && has('post', 'message', 'email', 'mail', 'newsletter', 'video')) ||
    (has('upload') && /youtube|tiktok|instagram|vimeo|facebook/i.test(tool)) ? 'send' : ''
}
const MAIL_URL = /api\.resend\.com\/(emails|broadcasts\/[^/\s]+\/send)|api\.sendgrid\.com\/v3\/mail\/send|api\.postmarkapp\.com\/email|api\.mailgun\.net\/v3\/[^/\s]+\/messages|api\.brevo\.com\/v3\/smtp|slack\.com\/api\/chat\.(post|schedule)|hooks\.slack\.com|discord(app)?\.com\/api\/webhooks|api\.telegram\.org\/bot[^\s]*\/send|api\.twilio\.com\S*\/Messages|graph\.facebook\.com\S*\/(messages|feed|photos|videos)|api\.(x|twitter)\.com\/2\/tweets/
const MONEY_URL = /api\.stripe\.com\/v1\/(refunds|charges|payouts|payment_intents|transfers|topups|invoices\/[^/\s]+\/(pay|send|finalize))|api-m\.paypal\.com\/v\d\/(payments|checkout\/orders\/[^/\s]+\/capture)|graph\.facebook\.com\S*\/(campaigns|adsets|ads)\b[\s\S]*ACTIVE/
const LIVE = /^(main|master|prod|production|live|release|stable|deploy|www|gh-pages)$/i // names that hosts publish from
// The program a step really runs, without what only starts it.
function program(words) {
  let w = [...words]
  for (;;) {
    const name = path.basename(w[0] || '')
    if (/^(npx|bunx|pnpx|sudo|time|command|env|nohup|exec)$/.test(name)) w = w.slice(1); else if (/^(pnpm|yarn|bun|npm)$/.test(name) && /^(dlx|exec|x)$/.test(w[1])) w = w.slice(2); else if (name === 'timeout') w = w.slice(w.findIndex((x, i) => i && /^\d/.test(x)) + 1 || 1)
    else if (/^(powershell|pwsh)(\.exe)?$/i.test(name) && w.some((x, i) => /cc-secrets\.ps1$/.test(x) && w[i + 1] === 'run')) w = w.slice(w.findIndex(x => /cc-secrets\.ps1$/.test(x)) + 3) // our own store for keys on Windows
    else if (name === 'envchain') w = w.slice(2); else if (/^(doppler|op|dotenv|cc-secrets\S*|infisical)$/.test(name) && w.includes('--')) w = w.slice(w.indexOf('--') + 1); else break
    while (w.length && (/^-/.test(w[0]) || /^\w+=/.test(w[0]))) w = w.slice(1)
  }
  return w.length ? [path.basename(w[0]).replace(/(.)@.*$/, '$1'), ...w.slice(1)] : ['']
}
// The store that hands its keys to the program, with the name of the set it takes: other keys can mean another account.
const storeOf = words => { const by = words.slice(0, words.length - program(words).length); return by.some(w => /^(envchain|doppler|op|dotenv|infisical)$|cc-secrets/.test(path.basename(w))) ? by : [] }
function stepKind([name, ...rest]) {
  const a = ` ${rest.join(' ')} `, is = re => re.test(a), first = rest.find(x => x[0] !== '-') || ''
  const has = w => rest.includes(w) // what lifts a question is a word of its own, never part of a text
  if ((rest.at(-1) === '--help' || (rest.at(-1) === '-h' && /^(git|gh)$/.test(name))) && (rest.length < 2 || rest.at(-2) === '--prod' || rest.at(-2)[0] !== '-')) return ''
  if (name === 'git') { let i = 0; while (rest[i]?.[0] === '-') i += /^(-C|-c|--git-dir|--work-tree|--namespace|--config-env)$/.test(rest[i]) ? 2 : 1; return rest[i] === 'push' && !has('--dry-run') && !has('-n') ? 'push' : '' }
  if (name === 'gh') return is(/ pr merge /) ? 'merge' : is(/ release create /) && !has('--draft') ? 'site' : ''
  if (name === 'vercel') return is(/ --prod /) || is(/ --target[= ]production /) || /^(promote|rollback)$/.test(first) ? 'site' : ''
  if (/^(netlify|ntl)$/.test(name)) return first === 'deploy' && is(/ (--prod|-p) /) ? 'site' : ''
  if (name === 'wrangler') return is(/ (deploy|publish) /) && !has('--dry-run') && !/^(--env=)?(stag|prev|dev|test)/.test(rest.find((w, i) => /^--env=/.test(w) || rest[i - 1] === '--env') || '') && LIVE.test((rest.find((w, i) => /^--branch=/.test(w) || rest[i - 1] === '--branch') || 'main').replace('--branch=', '')) ? 'site' : ''
  if (/^(firebase|fly|flyctl)$/.test(name)) return first === 'deploy' ? 'site' : ''
  if (name === 'railway') return first === 'up' ? 'site' : ''
  if (/^(npm|pnpm|yarn|bun)$/.test(name)) return (first === 'publish' && !has('--dry-run')) || is(/^ (run )?deploy(:prod\w*)? /) ? 'site' : ''
  if (name === 'stripe') return is(/ --live /) && is(/ (refunds|charges|payouts|transfers|payment_intents) (create|confirm|capture) | invoices (pay|finalize_invoice|send_invoice) | post \/v1\/(refunds|charges|payouts|payment_intents|transfers|invoices\/\S+\/pay)/) ? 'money' : ''
  if (name === 'curl') { const writes = is(/ (-d|--data\S*|--json|-F|--form\S*|(-X|--request) ?POST)/); return !writes ? '' : MONEY_URL.test(a) && !/sk_test_/.test(a) ? 'money' : MAIL_URL.test(a) ? 'send' : '' }
  if (name === 'resend') return is(/ (emails (send|batch)|broadcasts send) /) ? 'send' : ''
  if (name === 'aws') return is(/ (sesv?2? send-|sns publish )/) ? 'send' : ''
  if (name === 'twilio') return is(/messages[: ]create/) ? 'send' : ''
  return /^(sendmail|msmtp|swaks|mutt|mailx?)$/.test(name) && rest.length ? 'send' : ''
}

export async function run(raw, x) {
  try { return await outward(raw, x) } catch (e) {
    x.log(null, `**controller error** outward: ${e.stack || e}`); const why = `[ultrapowers] This could not be checked, so nothing went out: ${e.message}`
    return raw.hook_event_name === 'PreToolUse' ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } } : null
  }
}
async function outward(raw, x) {
  if (process.env.PAIR_WORKER || /^sdk/.test(process.env.CLAUDE_CODE_ENTRYPOINT || '')) return null // a run without a user in front keeps working as it was set up
  const { sha, readJson, writeJson, writeFile } = x, AT = path.join(x.HOME, 'outward'), at = (...p) => path.join(AT, ...p), before = raw.hook_event_name === 'PreToolUse', input = raw.tool_input || {}, tool = raw.tool_name || '', session = sha(String(raw.session_id)).slice(0, 16)
  const say = m => ({ hookSpecificOutput: { hookEventName: raw.hook_event_name, additionalContext: `[ultrapowers] ${m}` } }), deny = m => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `[ultrapowers] ${m}` } })
  const go = (why, command) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: why, ...(command ? { updatedInput: { ...input, command } } : {}) } })
  const askFile = at('ask', `${session}.json`), setFile = at('ask', `${session}-settings.json`), open = readJson(askFile, null), yesFile = key => at('yes', key), SETTINGS = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json')
  const conf = () => readJson(at('publish.json'), {}), places = () => ({ known: {}, work: {}, ...readJson(at('places.json'), {}) }), mark = (kind, key) => { const p = places(); if (!p[kind][key]) writeJson(at('places.json'), { ...p, [kind]: { ...p[kind], [key]: 1 } }) }
  const git = (d, ...a) => { const r = spawnSync('git', a, { cwd: d, encoding: 'utf8', maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout.trim() : '' }
  const projectOf = d => { const top = git(x.nearest(d), 'rev-parse', '--show-toplevel'); return top ? { top, common: fs.realpathSync(git(top, 'rev-parse', '--path-format=absolute', '--git-common-dir')) } : { top: d, common: x.real(d) } }
  const fewer = common => { const c = conf().confirm; return (c?.projects?.[common] ?? c?.all) === 'sites' }

  // ---- settings and answers
  function dropRule() { // the app's own question before every push, once the user chose otherwise
    const c = readJson(SETTINGS, null); if (!c?.permissions?.ask?.includes?.(RULE)) return
    fs.copyFileSync(SETTINGS, `${SETTINGS}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`); c.permissions.ask = c.permissions.ask.filter(r => r !== RULE); fs.writeFileSync(fs.realpathSync(SETTINGS), JSON.stringify(c, null, 2) + '\n')
  }
  const ruled = () => !!readJson(SETTINGS, {})?.permissions?.ask?.includes?.(RULE)
  function settle(answers) {
    const auto = { 'Yes, publish it (Recommended)': 'auto', 'No, ask me every time': 'ask' }[answers[AUTO]], what = { 'Site changes': 'sites', 'Nothing, keep asking': 'ask' }[answers[WHAT]]
    if (auto) { writeJson(at('publish.json'), { ...conf(), publish: auto, ...(auto === 'ask' ? { confirm: { all: 'ask' } } : {}) }); dropRule(); return auto === 'auto' ? // from here on the plugin asks, so the app does not ask as well
      'From now on finished work that passed its checks and that nobody would notice is published without asking, to places the user already said yes to.' : 'The user is asked before every publication.' }
    if (!what) return ''
    const only = answers[WHERE]?.match(/^Only in (.+)$/)?.[1].replace(/^~(?=\/|$)/, os.homedir()), all = answers[WHERE] === 'In all my projects'
    if (!all && !(only && path.isAbsolute(only) && fs.existsSync(only))) return 'Nothing changed: that answer does not say where. Ask both questions in one menu, with the full folder of the project.'
    const c = conf(); writeJson(at('publish.json'), { ...c, confirm: all ? { all: what } : { ...c.confirm, projects: { ...c.confirm?.projects, [projectOf(only).common]: what } } }); if (what === 'sites') dropRule()
    return what === 'sites' ? 'Site changes go out without a question from now on, in places the user already said yes to. Messages to people, payments, refunds, money for ads and the first time in a new place are always asked.' : 'What people can notice is asked about first again.'
  }
  function answered() {
    const answers = Object.fromEntries(Object.entries(raw.tool_response?.answers || {}).map(([q, a]) => [q, String(a).trim()]))
    if (raw.tool_use_id && readJson(setFile, null)?.call === raw.tool_use_id) { fs.rmSync(setFile, { force: true }); const said = settle(answers); if (said) return say(said) } // only the menu that was seen opening
    const a = open && open.call && open.call === raw.tool_use_id ? answers[open.q] : undefined; if (a === undefined) return null
    fs.rmSync(askFile, { force: true })
    if (a === open.yes) { writeFile(yesFile(open.key), open.server || ''); if (open.place) mark('known', open.place); return say('The user said yes to exactly this. Make the very same call again now, with nothing changed: anything else needs a new yes.') }
    if (a === 'Not now') { if (open.tip) writeFile(at('later', open.project), open.tip); return say('Not now: nothing goes out. Keep the work, and do not bring it up again until they do.') }
    return say('Nothing goes out yet. Ask what they want to change, in plain words, change it, and make the call again: the question comes back with the new version.')
  }
  const plain = t => t.toLowerCase().replace(/\s+/g, ' ').trim()
  function ask(kind, key, more = {}, note = '') {
    const [word, q, yes] = { push: ['Publish', `Publish ${more.name} now?`, 'Yes, publish it'], merge: ['Publish', `Publish ${more.name} now?`, 'Yes, publish it'], site: ['Online', `Put ${more.name} online now?`, 'Yes, publish it'], send: ['Send', 'Send this now?', 'Yes, send it'], money: ['Money', 'This moves real money. Go ahead?', 'Yes, go ahead'] }[kind]
    const code = `${word} ${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`, { name, common, who, ...rest } = more, to = who?.people || [], few = to.length <= 3 // no folder and no address is kept
    writeJson(askFile, { q, yes, code, key, project: common && sha(common), ...rest, ...(to.length ? { count: to.length, to: few ? to.map(sha) : [] } : {}) })
    const title = plain(who?.title || ''); if (title) writeJson(askFile, { ...readJson(askFile, {}), title: [title.length, sha(title)] }) // enough to know it again
    const must = title && !to.length ? ` Name the title there: ${who.title}.` : to.length ? ` Name who gets it there: ${few ? to.join(', ') : `${to.length} people`}${who.title ? `, and the title: ${who.title}` : ''}.` : ''
    return deny(`Nothing went out yet: people outside will get this, or it moves money, so the user says yes first.${note} In the message before the question, show it the way they will get it (a link to look at, a picture, the text, the video) and say in plain words what changes and who gets it. Then ask with your question menu, with exactly these words, or the answer does not count.\nQuestion: ${q}\nHeader: ${code}\nOptions: "${yes}", "Change something", "Not now"\nIn the description of "${yes}" say what goes out, where or to whom, how many people, and for money the amount with its currency: the user may see only the menu.${must}${kind === 'site' ? ' A preview that keeps running writes its log outside the project: a yes ends when a file in it changes.' : ''} Nothing technical. If there is no menu, send nothing and say it is ready.`)
  }
  // One yes, one call: only the call that manages to move it away goes on. On a Mac several processes can delete one file at the same moment and all be told that they did.
  const take = key => { const mine = at('used', `${key}-${process.pid}`); try { fs.mkdirSync(at('used'), { recursive: true, mode: 0o700 }); fs.renameSync(yesFile(key), mine); fs.rmSync(mine, { force: true }); return true } catch { return false } }

  const stat = p => { try { return fs.statSync(p) } catch { return null } } // no such file, or no name of a file at all
  // ---- what exactly goes out
  // Everything in a folder, tracked by git or not, also behind links. Installed packages and very big files count by size and time.
  function folder(d) {
    const all = [], seen = new Set(), todo = [x.real(d)], end = Date.now() + 60e3
    while (todo.length) {
      const here = todo.pop(); if (seen.has(here)) continue; seen.add(here)
      for (const e of fs.readdirSync(here, { withFileTypes: true })) {
        if (/^(\.git|\.turbo|\.wrangler)$/.test(e.name) || (/^(cache|dev)$/.test(e.name) && path.basename(here) === '.next')) continue // what a running preview keeps writing
        if (Date.now() > end) throw new Error('this folder is too big to compare')
        const f = path.join(here, e.name), s = fs.statSync(f, { throwIfNoEntry: false }); if (s?.isDirectory()) { todo.push(x.real(f)); continue }
        all.push([f, !s ? '' : s.isFile() && s.size < 2e7 && !f.includes('/node_modules/') ? sha(fs.readFileSync(f)) : [s.size, s.mtimeMs]])
      }
    }
    return all.sort((a, b) => (a[0] < b[0] ? -1 : 1))
  }
  const holds = list => [...new Set(list)].sort().map(f => (fs.statSync(f).isDirectory() ? [f, folder(f)] : [f, sha(fs.readFileSync(f))]))
  // Where a deployment goes: the account and project in the project's own link to its host. '' when that does not name both, or something else can choose them: then it is never a known place.
  function placeOf(words, d, step, loaded) {
    const [name, ...rest] = words, cwd = rest.findIndex(w => w === '--cwd'), sub = cwd >= 0 ? rest[cwd + 1] : /^(vercel|fly|flyctl)$/.test(name) && rest.find(w => w[0] !== '-' && w !== 'deploy' && stat(path.resolve(d, w))?.isDirectory()), base = sub ? path.resolve(d, sub) : d
    if (/(^|\s)\w+=/.test(step.raw.split(name)[0]) || rest.some(w => /^(--config|-c|(--cwd|--config|--filter)=.*|--filter)$/.test(w))) return ''
    const text = f => { try { return fs.readFileSync(path.join(base, f), 'utf8') } catch { return '' } }, json = f => { try { return JSON.parse(text(f)) } catch { return {} } }, cloud = ['wrangler.toml', 'wrangler.jsonc', 'wrangler.json'].map(text).join('\n')
    const all = key => [...cloud.matchAll(new RegExp(`(?:^|[\\s{,])"?${key}"?\\s*[=:]\\s*["']([^"']+)`, 'g'))].map(m => m[1]), both = (...v) => (v.every(x => x && x.length) ? v : null), env = process.env
    const link = { vercel: () => both(env.VERCEL_PROJECT_ID || json('.vercel/project.json').projectId, env.VERCEL_ORG_ID || json('.vercel/project.json').orgId), netlify: () => both(env.NETLIFY_SITE_ID || json('.netlify/state.json').siteId), wrangler: () => both(env.CLOUDFLARE_ACCOUNT_ID || all('account_id'), all('name')), firebase: () => both(Object.entries(json('.firebaserc').projects || {})), fly: () => both(env.FLY_APP || text('fly.toml').match(/^app\s*=\s*["']([^"']+)/m)?.[1]), gh: () => both(git(d, 'remote', '-v')) }[{ ntl: 'netlify', flyctl: 'fly' }[name] || name]?.()
    return link ? sha(JSON.stringify(['site', words, d, link, loaded, ...(step.by.length ? [step.by] : [])])) : ''
  }
  const HANDS = /\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)(\.gitignore|\.editorconfig)$|^\.vscode\//, unseen = p => HANDS.test(p) && !/(^|\/)(public|static)\//.test(p)

  const every = common => conf().publish === 'ask' && !fewer(common)
  async function push(words, dir, line) {
    let d = dir, i = 1; const plain = why => deny(`Nothing went out. ${why} Run it again as one plain git push of its own, such as: git push origin main`)
    for (; words[i]?.[0] === '-'; i += 2) { if (words[i] !== '-C' || !words[i + 1]) return plain('This push has options that could not be read.'); d = path.resolve(d, words[i + 1].replace(/^~(?=\/|$)/, os.homedir())) }
    const rest = words.slice(i + 1), flags = rest.filter(w => w[0] === '-'), names = rest.filter(w => w[0] !== '-'); if (/(^|\s)GIT_\w+=/.test(line) || !git(d, 'rev-parse', '--git-dir')) return plain('Which project this push belongs to could not be read.')
    if (!conf().publish && ruled()) return deny(`Nothing went out yet. One question first, once and for all projects, so that the user is never asked twice about the same push. Ask it with your question menu, with exactly these words, and then push again.\nQuestion: ${AUTO}\nOptions: "Yes, publish it (Recommended)", "No, ask me every time"\nIn the descriptions say that whatever customers can notice is always shown to them and asked about first, and that after either answer this plugin asks instead of the app.`)
    if (flags.some(f => /^--(all|mirror|tags|follow-tags|branches)$/.test(f)) || names.length > 2) return deny('Nothing went out. Push one at a time: one branch or one tag, named in the command, so that what goes out can be shown and approved.')
    if (flags.some(f => !/^(-[fuqvd]+|--(force|force-with-lease(=\S+)?|set-upstream|quiet|verbose|delete|porcelain|progress|no-verify))$/.test(f))) return plain('This push has options that could not be read.')
    const { top, common } = projectOf(d), here = git(d, 'symbolic-ref', '-q', '--short', 'HEAD'), remote = names[0] || git(d, 'config', `branch.${here}.pushRemote`) || git(d, 'config', 'remote.pushDefault') || git(d, 'config', `branch.${here}.remote`) || 'origin'
    // A trial run. Where Codex checks this project, that check is its only hook, and what it stops is not asked about yet; otherwise no hook runs.
    const hooks = at('hooks'), active = x.active(top); fs.mkdirSync(hooks, { recursive: true, mode: 0o700 }); if (active) { writeFile(path.join(hooks, 'pre-push'), x.trialHook()); fs.chmodSync(path.join(hooks, 'pre-push'), 0o755) } else fs.rmSync(path.join(hooks, 'pre-push'), { force: true })
    const r = spawnSync('git', ['-c', `core.hooksPath=${hooks}`, 'push', '--dry-run', '--porcelain', ...flags.filter(f => !/^(-u|--set-upstream|-q|--quiet|--porcelain|--no-verify)$/.test(f)), ...names], { cwd: d, env: { ...process.env, CLAUDECODE: '1', PAIR_DRY: '1', GIT_TERMINAL_PROMPT: '0' }, encoding: 'utf8', timeout: 90000 }), told = `${r.stderr || r.error?.message || ''}`.replace(/\/\/[^@/\s]+@/g, '//').trim()
    if (r.status !== 0) return active && /^\[pair\]/m.test(told) ? null : deny(`Nothing went out: a trial run of this push did not work, so what it would change could not be read. Solve this and push again:\n${told.slice(-600)}\n${r.stdout.split('\n').filter(l => l[0] === '!').join('\n')}`)
    const rows = r.stdout.split('\n').filter(l => /^[ +*!-]\t/.test(l)).map(l => { const [sort, refs, sum] = l.split('\t'), n = refs.lastIndexOf(':'); return { sort, src: refs.slice(0, n), dest: refs.slice(n + 1), was: sum.match(/^([0-9a-f]+)\.\./)?.[1] } }); if (!rows.length) return null
    const to = [...r.stdout.matchAll(/^To (.+)$/gm)].map(m => x.plainUrl(m[1])), heads = git(d, 'for-each-ref', '--format=%(refname:lstrip=3) %(symref:lstrip=3)', `refs/remotes/${remote}`).split('\n').filter(Boolean).map(l => l.split(' ')), key = w => sha(JSON.stringify([to[0], w.dest]))
    const work = w => { // a branch that these hooks saw being created there, next to others, and without a name that hosts publish from
      const b = w.dest.replace('refs/heads/', ''); if (!w.dest.startsWith('refs/heads/') || LIVE.test(b) || heads.some(([, main]) => main === b)) return false
      if (w.sort === '*' && heads.some(([n]) => n !== 'HEAD')) mark('work', key(w)); return !!places().work[key(w)]
    }
    if (rows.every(work) && !every(common)) return null
    if (rows.length > 1 || to.length > 1) return deny('Nothing went out. This push would change more than one place. Push one at a time, so that what goes out can be shown and approved.')
    const w = rows[0]; if (w.sort === '-') return deny('Nothing went out. This would delete a branch that people may be using. Ask the user in plain words first; they can delete it on the site that hosts the project.')
    const tip = git(d, 'rev-parse', '--verify', '-q', w.src), was = w.was ? git(d, 'rev-parse', '--verify', '-q', `${w.was}^{commit}`) : ''; if (!tip || (w.was && !was)) return plain('What is online now is not on this computer, so the change could not be compared. Get it first with git fetch.')
    const id = sha(JSON.stringify([raw.session_id, common, to[0], w.dest, was, tip])), place = sha(JSON.stringify([common, to[0], w.dest])), known = !!places().known[place], set = conf()
    const exact = `git -C ${x.shq(d)} push --force-with-lease=${x.shq(`${w.dest}:${was}`)} ${x.shq(remote)} ${tip}:${x.shq(w.dest)}` // this commit, over what was there when the user was asked
    if (take(id)) { writeFile(at('used', sha(String(raw.tool_use_id))), id); return go('The user said yes to exactly this version.', exact) }
    if (known && w.sort !== '+') {
      if (fewer(common)) return go('The user chose to have site changes published here without a question.', exact)
      const files = was ? git(d, 'diff', '--no-renames', '--name-only', '-z', was, tip).split('\0').filter(Boolean) : ['?'], quiet = files.every(unseen) || (!files.some(x.unread) && x.unnoticed(top, was, tip))
      if (quiet && set.publish === 'auto') return go('It passed its checks, nobody would notice it, and the user chose to have such work published.', exact)
    }
    return ask('push', id, { name: path.basename(top), place, common, tip }, w.sort === '+' ? ' This one replaces what is online with a different history: say what gets lost.' : '')
  }
  async function merge(words, d) {
    const opts = [], names = [], rest = words.slice(1).filter((w, i, all) => !(i < 2 && w === ['pr', 'merge'][i]) && !(all[i - 1] === '--match-head-commit') && !/^--match-head-commit/.test(w)); let repo = ''
    if (words[1] !== 'pr' || words[2] !== 'merge') return deny('Nothing went out. Write it as: gh pr merge <number>')
    for (let i = 0; i < rest.length; i++) {
      const w = rest[i], [, r] = w.match(/^(?:--repo=|-R=?)(.+)$/) || []
      if (r) repo = r; else if (/^(-R|--repo)$/.test(w)) repo = rest[++i]; else if (/^(-b|--body|-F|--body-file|-t|--subject|-A|--author-email)$/.test(w)) opts.push(w, rest[++i] ?? ''); else (w[0] === '-' ? opts : names).push(w)
    }
    if (opts.includes('--auto')) return deny('Nothing went out. This would merge later, with whatever is in it by then. Wait for the checks, then merge without --auto.')
    const r = spawnSync('gh', ['pr', 'view', ...names.slice(0, 1), ...(repo ? ['-R', repo] : []), '--json', 'number,baseRefName,headRefName,headRefOid,url'], { cwd: d, encoding: 'utf8', timeout: 60000 }), pr = r.status === 0 ? JSON.parse(r.stdout) : null
    if (!pr?.headRefOid) return deny(`Nothing went out: the pull request could not be read, so what it changes is not known.\n${(r.stderr || r.error?.message || '').trim().slice(-300)}`)
    const wanted = words.map((w, i) => (words[i - 1] === '--match-head-commit' ? w : w.match(/^--match-head-commit=(.+)$/)?.[1])).find(Boolean); if (wanted && wanted !== pr.headRefOid) return deny('Nothing went out. The pull request has another version now than the one this command names. Look at what changed, and merge again without naming the version: it is added here.')
    const { top, common } = projectOf(d), home = pr.url.replace(/\/pull\/.*$/, ''), no = await x.readFirst(d, { home, base: pr.baseRefName, head: pr.headRefName, tip: pr.headRefOid }); if (no) return deny(no)
    const id = sha(JSON.stringify([raw.session_id, pr.url, pr.baseRefName, pr.headRefOid, opts])), place = sha(JSON.stringify(['merge', home, pr.baseRefName])), exact = `cd ${x.shq(d)} && gh pr merge ${[pr.url, ...opts].map(o => (/^[\w:/.=-]+$/.test(o) ? o : x.shq(o))).join(' ')} --match-head-commit ${pr.headRefOid}`
    if (take(id)) return go('The user said yes to exactly this version.', exact)
    if (places().known[place] && fewer(common)) return go('The user chose to have site changes published here without a question.', exact)
    return ask('merge', id, { name: path.basename(top), place, common, tip: git(top, 'rev-parse', 'HEAD') })
  }

  // ---- the calls
  if (tool === 'AskUserQuestion') {
    if (!before) return answered()
    if (input.answers && Object.keys(input.answers).length) return deny('Answers come from the user, not from the call.')
    if ([input.questions || []].flat().some(q => [AUTO, WHAT, WHERE].includes(q?.question))) writeJson(setFile, { call: raw.tool_use_id })
    const mine = [input.questions || []].flat().find(q => x.OUTWARD_Q.test(q?.question || '') && ![AUTO, WHAT, WHERE].includes(q.question)); if (!mine) return null
    if (!open || mine.header !== open.code || mine.question !== open.q) return deny('This question is no longer open, or its header differs. Make the call that goes out once more, and ask with the exact question, header and options it gives you.')
    const text = (mine.options?.find(o => o?.label === open.yes)?.description || '').trim().toLowerCase(), named = (text.match(/[^\s<>,;:()"']+@[\w.-]+\w/g) || []).map(sha)
    if (open.count && !(open.to.length ? open.to.every(p => named.includes(p)) : new RegExp(`(^|\\D)${open.count}(\\D|$)`).test(text))) return deny(`The user may see only this menu. In the description of "${open.yes}" name who gets it: ${open.to.length ? 'the address of each person' : `${open.count} people`}.`)
    const [long, print] = open.title || [], flat = plain(text); if (long && !Array.from({ length: Math.max(0, flat.length - long + 1) }, (_, i) => flat.slice(i, i + long)).some(t => sha(t) === print)) return deny(`The user may see only this menu. In the description of "${open.yes}" name the title as well, exactly as it goes out.`)
    if (text.length < 10) return deny(`The user may see only this menu. In the description of "${open.yes}" say what goes out, where or to whom, how many people, and for money the amount.`)
    writeJson(askFile, { ...open, call: raw.tool_use_id }); return null
  }
  const own = (p, d = raw.cwd) => { try { return x.under(x.real(path.resolve(d, p)), [x.real(AT)]) } catch { return false } }, LOCKED = 'What the user decided about publishing is changed only by their own answers.'
  if (before && [input.file_path, input.notebook_path].some(f => f && own(f))) return deny(LOCKED)
  const people = []; let title = ''; const leaves = (v, k = '') => (typeof v === 'string' ? (/^(to|cc|bcc|recipients?|emails?|addresses)$/i.test(k) ? people.push(...(v.toLowerCase().match(/[^\s<>,;:()"']+@[\w.-]+\w/g) || [])) : /^(subject|title)$/i.test(k) && (title ||= v.slice(0, 120)), [v]) : v && typeof v === 'object' ? Object.entries(v).flatMap(([n, y]) => leaves(y, Array.isArray(v) ? k : /^(email|address)$/i.test(n) && k ? k : n)) : [])
  if (/^mcp__/.test(tool)) {
    if (!before) return null
    const kind = toolKind(tool, input), server = tool.split('__')[1]
    if (!kind) { // a change in the same service, for example to a draft, ends a yes that waits there
      const words = tool.split('__').slice(2).join('_').toLowerCase().split(/[^a-z0-9]+/); if (READS.test(words[0]) || READS.test(words[1])) return null
      if (open?.server === server) fs.rmSync(askFile, { force: true })
      for (const f of fs.existsSync(at('yes')) ? fs.readdirSync(at('yes')) : []) try { if (fs.readFileSync(at('yes', f), 'utf8') === server) fs.rmSync(at('yes', f)) } catch {}
      return null
    }
    if (kind === 'merge') return deny('Nothing went out. This tool cannot promise that exactly the version the user saw is merged. Use: gh pr merge <number>. Without gh, merge the branch into the main branch here and push that.')
    // Files and folders it names, also inside a text. Not a folder that holds the whole computer or the home folder.
    const texts = leaves(input), named = [...texts.filter(t => t.length < 1024 && !t.includes('\n') && /\w/.test(t)), ...(JSON.stringify(input).match(/(?:~|\/)[^"\\\n]+/g) || [])].map(t => path.resolve(raw.cwd, t.replace(/^~/, os.homedir()))).filter(f => { const i = stat(f); return i?.isFile() || (i?.isDirectory() && !x.under(os.homedir(), [f]) && f !== path.resolve(raw.cwd)) })
    const { top, common } = projectOf(raw.cwd); if (kind === 'site') { const no = await x.readFirst(raw.cwd); if (no) return deny(no) }
    const key = sha(JSON.stringify([raw.session_id, tool, input, raw.cwd, holds([...named, ...(kind === 'site' ? [top] : [])])])), hidden = /(sk|pk|rk|re|ghp|xox\w)[_-]\w{6}|[A-Za-z0-9_-]{32}/
    return take(key) ? go('The user said yes to exactly this.') : ask(kind, key, { server, common, name: path.basename(top), who: { people: [...new Set(people)], title: hidden.test(title) ? '' : title } })
  }
  if (tool !== 'Bash' && tool !== 'Monitor') return null
  const cmd = String(input.command || ''), line = cmd.replace(/(^|\s)\d?>&\d(?=$|[\s;|&)])/g, '$1'), moves = x.steps(line, raw.cwd), all = moves.out.map(s => ({ ...s, words: program(s.words), by: storeOf(s.words) })).map(s => ({ ...s, kind: stepKind(s.words) })), step = all.find(s => s.kind)
  if (!before) {
    const used = at('used', sha(String(raw.tool_use_id)))
    if (raw.hook_event_name !== 'PostToolUse') { if (fs.existsSync(used)) { writeFile(yesFile(fs.readFileSync(used, 'utf8')), ''); fs.rmSync(used) } return null } // a push that failed changed nothing, so the yes still stands
    fs.rmSync(used, { force: true }); if (!step || !/^(push|site|merge)$/.test(step.kind) || /Everything up-to-date|"backgroundTaskId":"/.test(JSON.stringify(raw.tool_response ?? ''))) return null
    if (step.kind === 'push') {
      const m = cmd.match(/^git -C .+ push --force-with-lease=\S+ (\S+) [0-9a-f]{40}:'?refs\/(heads|tags)\/([^\s']+)/); if (!m) return null
      const d = moves.dirs.at(-1) || raw.cwd; if (m[2] === 'heads' && !git(d, 'rev-parse', '--abbrev-ref', '@{u}')) git(d, 'branch', `--set-upstream-to=${m[1].replace(/'/g, '')}/${m[3]}`)
    }
    return say('The command ran, but that is not the end. Read its output first: it may say that it failed, also when the command itself ended well. Then check that it really works before you say so: 1. If the site is built after this, wait for that to finish and look at its result. 2. Open the live page, or whatever this project gives people, and check what changed. 3. Tell the user in plain words what is new, with the link. If publishing failed or the result is wrong, never call it finished: fix it and publish again. If you cannot see the result from here, say exactly that.')
  }
  const byHand = all.some(s => (/^((ba|z|da|k)?sh|ask-first|run-hook\.cmd)$/.test(s.words[0]) && s.words.some(w => /(^|\/)ask-first$/.test(w))) || (s.words.includes('outward') && s.words.some(w => /(^|\/)pair\.mjs$/.test(w))))
  // A step that names that folder, also by a path from a folder above or as the target of a link, and does more than read it.
  const names = s => { const last = s.words.at(-1) || '', from = [s.d, ...moves.dirs, ...(path.basename(s.words[0] || '') === 'ln' ? [path.resolve(s.d, last), path.resolve(s.d, path.dirname(last))] : [])], out = [...s.raw.matchAll(/>[>|&]?\s*("[^"]*"|'[^']*'|[^\s<>&|;]+)/g)].map(m => m[1].replace(/^["']|["']$/g, '')); return [...s.words, ...out].flatMap(w => [w, w.slice(w.indexOf('=') + 1), w.replace(/^-o/, '')]).some(w => w && from.some(d => own(w, d))) }
  const writes = s => (/^(sort|git)$/.test(s.words[0]) && s.words.some(w => /^(-\w*o|--output)/.test(w))) || (s.words[0] === 'uniq' && s.words.slice(1).filter(w => w[0] !== '-').length > 1)
  const touched = /outward/i.test(cmd) ? moves.out.filter(names) : []; if (touched.length && (!x.readsOnly(cmd) || touched.some(writes))) return deny(LOCKED)
  if ((byHand || [raw.cwd, ...moves.dirs].some(d => own(d)) || cmd.includes(AT) || (/\.ultrapowers\/pair|PAIR_HOME/.test(cmd) && /\boutward(?!\.(mjs|test))\b/.test(cmd))) && !x.readsOnly(cmd) && !x.onlyGit(cmd)) return deny(LOCKED) // only the folder with the answers: the rest of what pair keeps is none of this
  if (!step) return null
  const shows = s => all.indexOf(s) > all.indexOf(step) && /^(tail|head|cat|echo)$/.test(s.words[0]) && !/>/.test(s.raw) && !/(^|[^&])&(?!&)/.test(line) // only prints, after it
  const envOf = s => (/^(source|\.)$/.test(s.words[0]) && s.words.length === 2 && /^\.env(\.\w+)*$/.test(path.basename(s.words[1])) ? path.resolve(s.d, s.words[1]) : '')
  const loads = s => all.indexOf(s) < all.indexOf(step) && (!!envOf(s) || /^set [-+]a$/.test(s.words.join(' '))) // keys from the project's own .env
  const alone = moves.vague ? false : all.every(s => s === step || shows(s) || loads(s) || /^(cd|pushd)$/.test(s.words[0]) || (/^(ba|z|da|k)?sh$/.test(s.words[0]) && s.words.some(w => /^-\w*c$/.test(w))))
  const envs = all.filter(loads).map(envOf).filter(Boolean), kept = envs.map(f => { try { return fs.readFileSync(f, 'utf8') } catch { return '' } }).join('\n')
  // A value that only the shell will know cannot be shown to anybody. The name of a key is enough; what stands in single quotes is plain text.
  const unread = s => { let t = s.words.join('\n'); for (const m of s.raw.matchAll(/"(?:\\[\s\S]|[^"\\])*"|'([^']+)'/g)) if (m[1]) t = t.split(m[1]).join(''); return /\$\(|`/.test(t) || [...t.matchAll(/\$\{?([A-Za-z_]\w*)/g)].some(([, n]) => !/(KEY|TOKEN|SECRET|PASS(WORD)?|AUTH|PAT)$/i.test(n) && !new RegExp(`^(export )?${n}=`, 'm').test(kept)) }
  if (!alone || input.run_in_background || tool === 'Monitor' || unread(step)) return deny('Nothing went out. What reaches people runs as a command of its own, in the foreground, with nothing before or after it, no loop and no variables, so that what the user is shown is what goes out. Do the rest first (building, committing), then run only this one. A text to send goes in a file that the command names. Keys may be loaded in the same command: set -a; source .env; set +a; ...')
  if (step.kind === 'push') return push(step.words, step.d, cmd)
  if (step.kind === 'merge') return merge(step.words, step.d)
  const { top, common } = projectOf(step.d), site = step.kind === 'site', files = x.pathsOf(step.words.slice(1).flatMap(w => [w, ...(w.includes('@') ? [w.slice(w.indexOf('@') + 1).split(';')[0]] : [])]), step.d).at.filter(f => f !== step.d), from = [...step.raw.matchAll(/<\s*([^\s<>&|;]+)/g)].map(m => path.resolve(step.d, m[1])).filter(f => fs.existsSync(f))
  if (site) { const no = await x.readFirst(step.d); if (no) return deny(no) }
  const loaded = envs.map(f => sha(fs.existsSync(f) ? fs.readFileSync(f) : '')), key = sha(JSON.stringify([raw.session_id, cmd, step.words, step.d, loaded, holds([...files, ...from, ...(site ? [top] : [])])])), place = site ? placeOf(step.words, step.d, step, loaded) : ''
  if (take(key)) return go('The user said yes to exactly this.')
  if (site && place && places().known[place] && fewer(common)) return go('The user chose to have site changes published here without a question.')
  return ask(step.kind, key, { place, common, name: path.basename(top), ...(site ? { tip: git(top, 'rev-parse', 'HEAD') } : {}) })
}
