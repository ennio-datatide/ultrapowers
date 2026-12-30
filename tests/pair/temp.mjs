// Temporary folders for the tests. Each one made here is deleted when its test file is done, also after a failure.
// Only the folders on this list go, never others with a similar name: another run may be using those.
import diagnostics from 'node:diagnostics_channel'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after } from 'node:test'
const made = [], running = new Set(), wait = ms => new Promise(r => setTimeout(r, ms))
export const tempDir = prefix => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); made.push(d); return d }
// A test that fails halfway can leave programs behind that still write into its folder.
diagnostics.subscribe('child_process', ({ process: p }) => { running.add(p); p.once('exit', () => running.delete(p)); p.once('error', () => running.delete(p)) })
// One that is not our own child writes its number into the file "pid" of the folder.
const others = () => made.flatMap(d => { try { const pid = Number(fs.readFileSync(`${d}/pid`, 'utf8')); if (!(pid > 1)) return []; process.kill(pid, 0); return [pid] } catch { return [] } })
const ended = async ms => { for (const end = Date.now() + ms; running.size || others().length; await wait(50)) if (Date.now() > end) return false; return true }
after(async () => {
  for (const d of made) fs.rmSync(`${d}/slow`, { force: true }) // the stand-in model waits for as long as this file is there
  if (!await ended(20000)) { for (const p of running) p.kill('SIGKILL'); for (const pid of others()) try { process.kill(pid, 'SIGKILL') } catch {} await ended(2000) }
  const errors = []; for (const d of made) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }) } catch (e) { errors.push(e) }
  if (errors.length) throw new AggregateError(errors, `not deleted: ${errors.map(e => e.message).join('; ')}`)
})
