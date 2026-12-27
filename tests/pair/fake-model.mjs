#!/usr/bin/env node
// Stands in for both models. Flags any added line containing BUG.
import fs from 'node:fs'
const who = process.argv[2], p = fs.readFileSync(0, 'utf8'), d = process.env.FAKE_DIR
fs.appendFileSync(`${d}/calls`, `${who} ${p.startsWith('Review') ? 'review' : p.startsWith('Check') ? 'check' : 'draft'}\n`)
fs.writeFileSync(`${d}/last-prompt`, p); fs.writeFileSync(`${d}/last-files`, fs.readdirSync('.').map(f => fs.statSync(f).isFile() ? `${f}=${fs.readFileSync(f, 'utf8')}` : f).join('\n'))
if (fs.existsSync(`${d}/down`)) { console.error('quota'); process.exit(1) }
if (p.startsWith('Review')) {
  const bug = p.slice(p.lastIndexOf('\nDIFF\n')).split('\n').some(l => /^\+.*BUG/.test(l)) && !p.includes('PROVEN FALSE')
  console.log(JSON.stringify({ findings: bug ? [{ severity: 'blocking', where: 'x', problem: 'bug', proof: 'p' }] : [] }))
} else if (p.startsWith('Check')) console.log(JSON.stringify({ blockers: p.includes('BADPLAN') ? ['fix the plan'] : [] }))
else console.log(JSON.stringify({ plan: 'PARTNER PLAN', directions: fs.existsSync(`${d}/design`) ? ['A', 'B', 'C'].map(name => ({ name, description: `look ${name}` })) : [] }))
