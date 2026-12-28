// Runs all Pair tests on many cores: node tests/pair/run.mjs [file or part of a name ...]
// Each test starts real programs one after another, so one file at a time leaves most of the computer idle. Here every worker takes the next few tests.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const dir = import.meta.dirname, want = process.argv.slice(2), workers = Number(process.env.WORKERS) || Math.max(2, os.availableParallelism() - 2), t0 = Date.now()
const esc = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), timesFile = path.join(os.tmpdir(), 'pair-test-times.json'), times = (() => { try { return JSON.parse(fs.readFileSync(timesFile, 'utf8')) } catch { return {} } })()
for (const f of ['pair.mjs', 'outward.mjs']) if (spawnSync(process.execPath, ['--check', path.join(dir, '../../pair', f)], { stdio: 'inherit' }).status) process.exit(1) // one typing mistake is not worth 400 failures
const jobs = [], known = new Set()
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.test.mjs'))) {
  const names = [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/^test\((['"`])((?:\\.|(?!\1).)*)\1/gm)].map(m => m[2].replace(/\\(.)/g, '$1')).filter(n => !n.includes('${'))
  for (const n of names) { if (want.length && !want.some(w => f.startsWith(w) || n.includes(w))) continue; if (known.has(f + n)) throw new Error(`two tests are called "${n}" in ${f}`); known.add(f + n); jobs.push({ f, n, args: ['--test-name-pattern', `^${esc(n)}$`] }) }
  if (!want.length || want.some(w => f.startsWith(w))) jobs.push({ f, n: '(the rest)', args: names.flatMap(n => ['--test-skip-pattern', `^${esc(n)}$`]) }) // tests made in a loop have no fixed name
}
jobs.sort((a, b) => (times[b.f + b.n] ?? 4000) - (times[a.f + a.n] ?? 4000)) // the longest first
let pass = 0, bad = 0, next = 0
const one = j => new Promise(done => {
  const t = Date.now(), p = spawn(process.execPath, ['--test', '--test-reporter=tap', ...j.args, path.join(dir, j.f)]); let o = ''; p.stdout.on('data', d => (o += d)); p.stderr.on('data', d => (o += d))
  p.on('close', code => {
    const n = k => Number(o.match(new RegExp(`^# ${k} (\\d+)`, 'm'))?.[1] || 0), ok = code === 0 && !n('fail') && (j.n === '(the rest)' || n('pass') + n('skipped') + n('todo') >= 1)
    times[j.f + j.n] = Date.now() - t; pass += n('pass'); if (!ok) { bad++; console.log(`FAILED ${j.f}: ${j.n}\n${o.split('\n').filter(l => /error:|expected:|actual:|test\.mjs:\d+|not ok/.test(l)).slice(0, 14).join('\n').slice(0, 1800)}\n`) } done()
  })
})
await Promise.all(Array.from({ length: workers }, async () => { while (next < jobs.length) await one(jobs[next++]) }))
fs.writeFileSync(timesFile, JSON.stringify(times))
console.log(`${pass} passed, ${bad} failed, ${Math.round((Date.now() - t0) / 1000)} s with ${workers} at a time. Slowest: ${Object.entries(times).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${Math.round(v / 1000)} s ${k.slice(0, 60)}`).join(' | ')}`)
process.exitCode = bad ? 1 : 0
