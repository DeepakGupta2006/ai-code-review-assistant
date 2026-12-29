// Sends email through Brevo's HTTPS API (Render's free plan blocks normal SMTP, so the web API is used).
// Email is optional: with no BREVO_API_KEY or MAIL_FROM, mailEnabled() is false and nothing is ever sent.
// Nothing here throws. A failed email must never break a review.
const ENDPOINT = 'https://api.brevo.com/v3/smtp/email'

export const mailEnabled = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM)

export async function sendMail({ to, subject, html, text }, fetchFn = fetch) {
  if (!mailEnabled()) return { ok: false, reason: 'not_configured' }
  try {
    const res = await fetchFn(ENDPOINT, {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: process.env.MAIL_FROM_NAME || 'AI Code Review', email: process.env.MAIL_FROM },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      console.error(`Email failed (${res.status}):`, body.slice(0, 200)) // the API key is never logged
      return { ok: false, reason: `http_${res.status}` }
    }
    return { ok: true }
  } catch (err) {
    console.error('Email failed:', err.name)
    return { ok: false, reason: 'network' }
  }
}

// A small cap per person per hour, so the free 300 a day is never used up by one account
const WINDOW = 60 * 60 * 1000
const sent = new Map()
export function allowMail(userId, max = Number(process.env.MAIL_PER_HOUR) || 20, now = Date.now()) {
  const recent = (sent.get(userId) || []).filter((t) => now - t < WINDOW)
  if (recent.length >= max) { sent.set(userId, recent); return false }
  recent.push(now); sent.set(userId, recent)
  return true
}
export const resetMailLimits = () => sent.clear()
