#!/usr/bin/env node
// Stands in for both models. Flags added lines containing BUG; a recheck looks for BUG in the files themselves.
import fs from 'node:fs'
import { spawn } from 'node:child_process'
const who = process.argv[2], p = fs.readFileSync(0, 'utf8'), d = process.env.FAKE_DIR, has = f => fs.existsSync(`${d}/${f}`)
const job = p.startsWith('Recheck') ? 'recheck' : p.startsWith('Review') ? 'review' : p.startsWith('Check this spec') ? 'spec' : p.startsWith('Check') ? 'check' : 'draft'
fs.appendFileSync(`${d}/calls`, `${who} ${job}${process.argv[3] ? ` resumed ${process.argv[3]}` : ''}\n`)
const files = fs.readdirSync('.').map(f => fs.statSync(f).isFile() ? `${f}=${fs.readFileSync(f, 'utf8')}` : f).join('\n')
fs.writeFileSync(`${d}/last-prompt`, p); fs.writeFileSync(`${d}/last-files`, files)
if (has('launcher') && !process.env.INNER) { spawn(process.execPath, ['-e', 'setTimeout(() => {}, 15000)'], { stdio: 'inherit' }); await new Promise(() => setTimeout(() => {}, 15000)) } // starts a reader that keeps the pipes open
while (has('slow')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
if (has('down')) { console.error('quota'); process.exit(1) }
const f = { harm: 'data', reach: 'ordinary', since: 'this change', quote: '', where: 'x', problem: 'bug', proof: 'p', ...(has('facts') ? JSON.parse(fs.readFileSync(`${d}/facts`, 'utf8')) : {}) }, missing = has('incomplete') && !/^PLAN\n\(small/m.test(p), extra = has('advice') ? [{ ...f, harm: 'none', problem: 'odd list' }] : []
// Lines of "Done when": all work, except those the file "works" answers in another way.
const say = has('works') ? JSON.parse(fs.readFileSync(`${d}/works`, 'utf8')) : {}, lines = p.match(/^Answer in "done"[^\n]*\n((?:\d+\. [^\n]*\n)+)/m)?.[1].trim().split('\n') || []
const noticed = has('noticed') ? fs.readFileSync(`${d}/noticed`, 'utf8') : 'yes'
const done = { noticed, ...(lines.length ? { done: lines.map((x, i) => ({ number: i + 1, works: say[i + 1] || 'yes', why: 'w' })) } : {}) }
if (job === 'review') console.log(JSON.stringify({ findings: [...(missing || has('later-bad') || p.slice(p.lastIndexOf('\nDIFF\n')).split('\n').some(l => /^\+.*BUG/.test(l)) ? [f] : []), ...extra], ...done }))
else if (job === 'recheck') console.log(JSON.stringify({ checks: [{ number: 1, settled: !missing && (!files.includes('BUG') || p.includes('PROVEN FALSE')), why: '' }], broke: has('broke') ? [{ ...f, problem: 'new break', cause: f.cause || { file: 'app.js', line: 1 } }] : [], ...done }))
else if (job === 'check' || job === 'spec') console.log(JSON.stringify({ blockers: p.includes('BADPLAN') ? ['fix the plan'] : [] }))
else console.log(JSON.stringify({ plan: 'PARTNER PLAN', directions: has('design') ? ['A', 'B', 'C'].map(name => ({ name, description: `look ${name}` })) : [] }))
