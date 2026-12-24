import { callGemini } from './gemini.js'
import { AiError } from './errors.js'
import { SYSTEM_PROMPT, buildPrompt } from './prompt.js'
import { aiFinding, aiResult } from './schema.js'

// Stage 2 of the review: ask the AI, check the answer, and clean it up.
// `call` can be replaced in tests.
export async function runAiReview({ code, language, staticFindings }, call = callGemini) {
  const { data, model } = await call({ system: SYSTEM_PROMPT, prompt: buildPrompt({ code, language, staticFindings }) })

  const parsed = aiResult.safeParse(data)
  if (!parsed.success) throw new AiError('invalid_output', 'The AI answer was not in the expected format. Please try again.')
  const { summary, strengths, improvements } = parsed.data

  const lineCount = code.split('\n').length
  const seen = new Set(staticFindings.map((f) => `${f.line_number}|${f.category}`))
  const findings = []
  for (const raw of parsed.data.findings) {
    const f = aiFinding.safeParse(raw)
    if (!f.success || !f.data.issue) continue
    const item = f.data
    // A line number that is not in the file is ignored
    if (item.line_number !== null && (item.line_number < 1 || item.line_number > lineCount)) item.line_number = null
    // Skip what a static tool already reported on the same line
    if (item.line_number !== null && seen.has(`${item.line_number}|${item.category}`)) continue
    findings.push(item)
    if (findings.length === 10) break
  }

  return { summary, strengths, improvements, findings, model }
}
