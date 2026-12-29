import { gradeFor } from './score.js'
import { languageLabel } from './languages.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// reviews: [{ id, title, language, score, counts: { critical, high, medium, low } }]
export function buildEmail({ name, kind, reviews, appUrl }) {
  const who = (name || '').trim() || 'there'
  const ai = kind === 'ai'
  const subject = ai
    ? 'Your AI review is ready'
    : reviews.length === 1 ? 'Your code review is ready' : `Your ${reviews.length} code reviews are ready`
  const intro = ai ? 'The AI review of your code has finished.' : reviews.length === 1 ? 'Your code review has finished.' : 'Your code reviews have finished.'
  const line = (r) => {
    const score = typeof r.score === 'number' ? `${r.score}/100 (${gradeFor(r.score)})` : 'no score'
    const c = r.counts
    return { title: r.title, lang: languageLabel(r.language), score, found: `${c.critical} critical, ${c.high} high, ${c.medium} medium, ${c.low} low`, url: `${appUrl}/reviews/${r.id}` }
  }
  const rows = reviews.slice(0, 10).map(line)
  const more = reviews.length > rows.length ? `and ${reviews.length - rows.length} more` : ''

  const text = [
    `Hi ${who},`, '', intro, '',
    ...rows.map((r) => `- ${r.title} (${r.lang}): ${r.score}. Found: ${r.found}.\n  ${r.url}`),
    ...(more ? [more] : []), '',
    'You get this email because you switched on email notifications in your profile. You can switch it off there at any time.',
  ].join('\n')

  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;color:#111">
<h2 style="margin:0 0 12px">${esc(subject)}</h2>
<p>Hi ${esc(who)},</p><p>${esc(intro)}</p>
<ul style="padding-left:18px">${rows.map((r) => `<li style="margin-bottom:10px"><strong>${esc(r.title)}</strong> (${esc(r.lang)})<br>Score: ${esc(r.score)}<br>Found: ${esc(r.found)}<br><a href="${esc(r.url)}">Open the report</a></li>`).join('')}</ul>
${more ? `<p>${esc(more)}</p>` : ''}
<p style="color:#666;font-size:12px">You get this email because you switched on email notifications in your profile. You can switch it off there at any time.</p></div>`
  return { subject, html, text }
}
