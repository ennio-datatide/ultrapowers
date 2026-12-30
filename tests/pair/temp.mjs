// Temporary folders for the tests. Each one made here is deleted when its test file is done, also after a failure.
// Only the folders on this list go, never others with a similar name: another run may be using those.
import diagnostics from 'node:diagnostics_channel'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after } from 'node:test'
const made = [], started = [], awaited = [], wait = ms => new Promise(r => setTimeout(r, ms))
export const tempDir = prefix => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); made.push(d); return d }
// A test that fails halfway can leave programs behind that still write into its folder. Node reports every program this process starts.
// They are known by Node's own handle and never by a number, which the system may have given to another program since.
diagnostics.subscribe('child_process', ({ process: p }) => { started.push(p) })
const alive = () => started.filter(p => p.pid !== undefined && p.exitCode === null && p.signalCode === null)
// A program that was started by one of ours has no handle here. The test says how to see that it has ended.
export const waitFor = (name, ended) => { awaited.push({ name, ended }) }
const left = () => [...alive().map(p => p.spawnargs.join(' ')), ...awaited.filter(a => !a.ended()).map(a => a.name)]
after(async () => {
  for (const d of made) fs.rmSync(`${d}/slow`, { force: true }) // the stand-in model waits for as long as this file is there
  for (const p of alive()) p.kill('SIGCONT') // a test may have paused it
  for (const end = Date.now() + 20000; left().length && Date.now() < end;) await wait(50)
  const names = left()
  if (names.length) {
    for (const p of alive()) p.kill('SIGKILL') // so the run can end. What they started may go on, so the folders stay
    throw new Error(`cleanup failed, still running: ${names.join(', ')}; not deleted: ${made.join(', ')}`)
  }
  const errors = []; for (const d of made) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) } catch (e) { errors.push(e.message) }
  if (errors.length) throw new Error(`cleanup failed, not deleted: ${errors.join('; ')}`)
})
