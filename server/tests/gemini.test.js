import { it } from 'vitest'
import assert from 'node:assert/strict'
import { cleanModel, callGemini } from '../src/ai/gemini.js'

const KEY = { GEMINI_API_KEY: 'k' }

it('cleanModel tidies a model name and rejects nonsense', () => {
  assert.equal(cleanModel(undefined), 'gemini-3.5-flash-lite')
  assert.equal(cleanModel(''), 'gemini-3.5-flash-lite')
  assert.equal(cleanModel('  gemini-3.8-flash '), 'gemini-3.8-flash')
  assert.equal(cleanModel('"gemini-3.8-flash"'), 'gemini-3.8-flash')
  assert.equal(cleanModel('models/gemini-3.8-flash'), 'gemini-3.8-flash')
  assert.equal(cleanModel('gemini 3.8 flash'), null)
  assert.equal(cleanModel('Gemini Hydrogen'), null)
  assert.equal(cleanModel('gemini-4-hydrogen'), 'gemini-4-hydrogen')
})

it('a bad model name never calls the network', async () => {
  let called = 0
  await assert.rejects(callGemini({ system: 's', prompt: 'p' }, { env: { ...KEY, GEMINI_MODEL: 'Gemini Hydrogen' }, fetchFn: async () => { called++ } }), /valid model name/)
  assert.equal(called, 0)
})

it('a 400 about the model name gives a clear message after only one call', async () => {
  let n = 0
  const fetchFn = async () => { n++; return { ok: false, status: 400, json: async () => ({ error: { message: '* GenerateContentRequest.model: unexpected model name format' } }) } }
  await assert.rejects(callGemini({ system: 's', prompt: 'p' }, { env: { ...KEY, GEMINI_MODEL: 'x' }, fetchFn }), /did not accept the model name/)
  assert.equal(n, 1)
})

it('the API key goes in a header and never in the URL', async () => {
  let seen
  const fetchFn = async (url, opts) => { seen = { url: String(url), headers: opts.headers }; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }) } }
  await callGemini({ system: 's', prompt: 'p' }, { env: { GEMINI_API_KEY: 'SECRET_ABC' }, fetchFn })
  assert.ok(!seen.url.includes('SECRET_ABC'))
  assert.equal(seen.headers['x-goog-api-key'], 'SECRET_ABC')
})
