// What Gemini and OpenCode load at the start of a session really exists and arrives once.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

test('every file GEMINI.md imports exists', () => {
  const imports = [...fs.readFileSync(path.join(root, 'GEMINI.md'), 'utf8').matchAll(/^@(\S+)/gm)].map(m => m[1])
  assert.ok(imports.length > 0)
  for (const file of imports) assert.ok(fs.existsSync(path.join(root, file)), file)
})

test('OpenCode puts the introduction in the first message, once', async () => {
  const mod = await import(path.join(root, '.opencode/plugins/ultrapowers.js'))
  const hooks = await Object.values(mod).find(x => typeof x === 'function')({})
  const output = { messages: [{ info: { role: 'user' }, parts: [{ type: 'text', text: 'hello' }] }] }
  const transform = hooks['experimental.chat.messages.transform']
  await transform({}, output)
  await transform({}, output)
  const { parts } = output.messages[0]
  assert.equal(parts.length, 2)
  assert.match(parts[0].text, /Grill ──► Spec/)
  assert.equal(parts[1].text, 'hello')
})
