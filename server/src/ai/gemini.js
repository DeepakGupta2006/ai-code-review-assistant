import { AiError } from './errors.js'

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
// Model names change often. Set GEMINI_MODEL in server/.env to a current ID from Google AI Studio.
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
const TIMEOUT_MS = 60000

// Clean up GEMINI_MODEL: remove spaces, quotes and a leading "models/". Returns null if it still looks wrong.
export function cleanModel(value) {
  const m = String(value || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim()
    .replace(/^models\//i, '')
  if (!m) return DEFAULT_MODEL
  return /^[a-z0-9][a-z0-9._-]*$/i.test(m) ? m : null
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function post(url, body, key, fetchFn) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    return await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (err) {
    if (err.name === 'AbortError') throw new AiError('timeout', 'The AI took too long to answer. Please try again.')
    throw new AiError('unavailable', 'Could not reach the Gemini API. Check your internet connection and try again.')
  } finally {
    clearTimeout(timer)
  }
}

function describeFailure(status, apiMessage, model) {
  const msg = String(apiMessage || '')
  if (status === 429) return new AiError('rate_limit', 'The free Gemini limit was reached. Wait a minute and try again.')
  if (status === 400 && /model/i.test(msg)) {
    return new AiError('model', `Gemini did not accept the model name "${model}". In server/.env use only the ID, like GEMINI_MODEL=gemini-3.8-flash (no spaces, quotes or "models/").`)
  }
  if (status === 404) {
    return new AiError('model', `Gemini model "${model}" was not found. Set GEMINI_MODEL in server/.env to a current model ID from Google AI Studio.`)
  }
  if (status === 401 || status === 403 || /api key/i.test(msg)) {
    return new AiError('bad_key', 'The Gemini API key was rejected. Check GEMINI_API_KEY in server/.env.')
  }
  if (status >= 500) return new AiError('unavailable', 'Gemini is busy right now. Please try again in a moment.')
  return new AiError('failed', 'The AI request was rejected. Please try again.')
}

// Pull the answer text out of a Gemini response (skipping "thinking" parts)
export function extractText(data) {
  if (data?.promptFeedback?.blockReason) {
    throw new AiError('blocked', 'Gemini declined to review this code.')
  }
  const cand = data?.candidates?.[0]
  const text = (cand?.content?.parts || [])
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
  if (!text.trim()) {
    if (cand?.finishReason === 'SAFETY') throw new AiError('blocked', 'Gemini declined to review this code.')
    throw new AiError('invalid_output', 'The AI returned an empty answer. Please try again.')
  }
  return text
}

// Models usually return clean JSON, but sometimes wrap it in ```json fences
export function parseJson(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(cleaned)
  } catch {
    const a = cleaned.indexOf('{')
    const b = cleaned.lastIndexOf('}')
    if (a !== -1 && b > a) {
      try {
        return JSON.parse(cleaned.slice(a, b + 1))
      } catch {
        /* fall through */
      }
    }
    throw new AiError('invalid_output', 'The AI answer was not in the expected format. Please try again.')
  }
}

// Calls Gemini. By default it returns the parsed JSON object; with json: false it returns plain text.
export async function callGemini({ system, prompt, json = true }, { fetchFn = fetch, retryDelayMs = 3000, env = process.env } = {}) {
  const key = env.GEMINI_API_KEY
  if (!key) throw new AiError('not_configured', 'AI review is not set up on the server (GEMINI_API_KEY is missing).')
  const model = cleanModel(env.GEMINI_MODEL)
  if (!model) {
    throw new AiError('model', 'GEMINI_MODEL in server/.env is not a valid model name. Use only the ID, like gemini-3.8-flash, with no spaces or quotes.')
  }
  const url = `${BASE}/${encodeURIComponent(model)}:generateContent`

  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 8192, ...(json ? { responseMimeType: 'application/json' } : {}) },
  }

  let useJsonMode = json
  let retried = false
  for (;;) {
    const payload = useJsonMode || !json ? body : { ...body, generationConfig: { ...body.generationConfig, responseMimeType: undefined } }
    const res = await post(url, payload, key, fetchFn)
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      const text = extractText(data)
      return { data: json ? parseJson(text) : text, model }
    }

    const apiMessage = data?.error?.message
    console.error(`Gemini error ${res.status}: ${String(apiMessage || '').slice(0, 200)}`)

    // Some models reject JSON mode: try once more asking for JSON in the prompt only
    if (res.status === 400 && useJsonMode && !/api key|model name|model/i.test(String(apiMessage))) {
      useJsonMode = false
      continue
    }
    // Busy or rate limited: wait once and try again
    if ([429, 500, 502, 503, 504].includes(res.status) && !retried) {
      retried = true
      await sleep(retryDelayMs)
      continue
    }
    throw describeFailure(res.status, apiMessage, model)
  }
}
