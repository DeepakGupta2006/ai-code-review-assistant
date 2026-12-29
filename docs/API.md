# API reference

Base URL: `http://localhost:5000` locally, or your Render address when deployed.

All `/api/...` routes need a login. Send the Supabase session token:

```
Authorization: Bearer <access_token>
```

Bodies are JSON (`Content-Type: application/json`) except the upload route, which is `multipart/form-data`. Errors are always `{ "error": "message" }` and the message is safe to show to a user.

## Common errors

| Status | Meaning |
|--------|---------|
| 400 | Invalid input. The message says what is wrong |
| 401 | `Please log in` (no token) or `Session expired, log in again` |
| 404 | `Review not found`. Also used when the review belongs to someone else |
| 413 | `Request is too large` (JSON body over 1 MB) |
| 429 | Too many requests, or an AI request is already running for you |
| 500 | Something failed on the server. Details are in the server log, never in the response |
| 502, 503, 504 | The AI service failed, is not configured, or timed out |

## Rate limits

| Limit | Applies to | Window |
|-------|-----------|--------|
| 600 requests per IP | every `/api` route | 15 minutes |
| 30 per user | `POST /api/reviews`, `POST /api/reviews/upload` | 10 minutes |
| 10 per user | `POST /api/reviews/:id/ai`, `POST /api/reviews/:id/docs` (shared) | 10 minutes |

Blocked requests get `429` with a friendly message. Standard `RateLimit` headers show what is left. Only one AI request per user can run at the same time.

## Health

### `GET /health`
No login. Returns `{ "ok": true }`. Used by Render to check the server.

## Profile

### `GET /api/profile`
Returns `{ "name": "Deepak", "email": "a@b.com", "created_at": "...", "show_on_leaderboard": false, "is_admin": false, "email_notifications": false, "mail_available": true }`. `is_admin` can only be changed in the database, never through the API.

### `PATCH /api/profile`
Body `{ "name": "New name" }`. The name is trimmed and must be 1 to 60 characters, otherwise `400 Name must be 1 to 60 characters`. Optional `"emailNotifications": true|false` (opt in to emails) and `"showOnLeaderboard": true|false` switches the leaderboard opt-in (anything else is `400`). Returns the updated profile.

## Creating reviews

### `POST /api/reviews`  (paste code)
Body:

```json
{ "projectName": "My shop", "language": "javascript", "code": "const a = 1\n" }
```

| Field | Rules |
|-------|-------|
| `language` | `javascript`, `typescript`, `python`, `java`, `c`, `cpp`, `csharp`, `go`, `php` or `rust` |
| `code` | text, at most 100,000 characters and 1,000 lines, not empty |
| `projectName` | optional, at most 80 characters. Empty becomes `Untitled review` |

Runs static analysis and metrics, then returns **`201`** `{ "id": "<review id>" }`.

### `POST /api/reviews/upload`  (upload files)
`multipart/form-data` with one to five fields named `files`, and an optional text field `projectName`.

- Allowed: `.js`, `.jsx`, `.py`. At most 200 KB and 1,000 lines per file. Empty and binary files are rejected.
- One review is created per file, all in one project.

Returns **`201`** `{ "id": "<first review id>", "ids": ["<id>", "..."] }`.

## Reading reviews

### `GET /api/reviews`  (history list)

| Query | Values | Default |
|-------|--------|---------|
| `q` | search text (file name, project name, AI summary), max 60 characters | none |
| `language` | `all` or any language id listed above | `all` |
| `grade` | `all`, `excellent` (90-100), `good` (75-89), `needs_work` (50-74), `poor` (0-49) | `all` |
| `ai` | `all`, `yes` (AI review done) | `all` |
| `sort` | `newest`, `oldest`, `score_high`, `score_low` | `newest` |
| `page` | 1 or more | 1 |
| `pageSize` | 1 to 50 | 10 |

A wrong value never causes an error. It falls back to the default. Response:

```json
{
  "items": [{
    "id": "…", "project_name": "My shop", "file_name": "shop.js", "language": "javascript",
    "score": 82, "grade": "Good",
    "counts": { "critical": 0, "high": 1, "medium": 2, "low": 0 }, "total_findings": 3,
    "ai": true, "docs": false, "snippet": "First 160 characters of the AI summary", "created_at": "…"
  }],
  "total": 29, "page": 1, "pageSize": 10, "totalPages": 3
}
```

### `GET /api/reviews/stats`
Returns the dashboard numbers and chart data:

```json
{ "total": 29, "average_score": 87.4, "ai_reviewed": 3,
  "trend": [{ "date": "2026-12-25T11:07:00Z", "score": 78 }],
  "severity": { "critical": 0, "high": 6, "medium": 14, "low": 30 } }
```

`average_score` is `null` when there are no scores. `trend` is the last 20 scored reviews, oldest first. `severity` counts findings in the 50 newest reviews.

### `GET /api/reviews/:id`  (full report)

```json
{
  "id": "…", "language": "python", "code": "…", "file_name": null,
  "created_at": "…", "project_name": "My shop",
  "files": [{ "id": "…", "file_name": "a.js" }],
  "static": { "ran": ["pylint", "bandit"], "skipped": [], "total": 12, "bySeverity": {} },
  "complexity": { "ok": true, "loc": { "total": 17, "code": 12 }, "functions": 2, "classes": 0,
                  "avgComplexity": 1.5, "maxComplexity": 2, "maxNesting": 1, "topFunctions": [] },
  "score": { "value": 78, "grade": "Good", "breakdown": [{ "severity": "high", "count": 2, "points": 16 }] },
  "ai": null,
  "docs": null,
  "findings": [{
    "id": "…", "source": "eslint", "severity": "high", "issue": "…", "explanation": "…",
    "suggested_fix": "…", "file_name": null, "line_number": 10, "rule": "no-undef", "category": "…"
  }]
}
```

- `findings.source` is `eslint`, `prettier`, `pylint`, `bandit`, `jscpd`, `metrics` (code smells) or `ai`.
- `severity` is `critical`, `high`, `medium` or `low`.
- `static` is `{ "error": true }` and `score` is `null` if the analysis itself failed. `complexity` has `ok: false` and a reason if the code has a syntax error.
- `ai` is `null` until an AI review has run. Afterwards it is `{ "status": "done" | "failed", "model", "ran_at", "summary", "strengths": [], "improvements": [], "error"? }`.
- `docs` is `null` until generated, then `{ "markdown", "model", "generated_at" }`.

### `POST /api/profile/test-email`
Sends one test email to your own address. `503` if the server has no email keys, `429` after 3 in an hour, `502` if the email service refuses the message.

## AI features

### `POST /api/reviews/:id/ai`
No body. Sends the code to Gemini, saves the summary, strengths, improvements, up to 3 refactoring ideas (`ai.refactors`: `title`, `line_number`, `why`, `before`, `after`) and AI findings (replacing any earlier AI findings) and returns the **same shape as `GET /api/reviews/:id`**. If the AI fails, earlier results are kept and one of these is returned:

| Status | Message meaning |
|--------|-----------------|
| 429 | AI quota reached, or `An AI request is already running…` |
| 503 | `GEMINI_API_KEY` is not set on the server |
| 504 | The AI took too long |
| 502 | Any other AI failure (bad key, bad model name, unreadable answer) |

### `POST /api/reviews/:id/docs`
No body. Generates README-style Markdown for the code, saves it and returns the same full report shape with `docs` filled in. Same errors as above. It shares one limit and one "running" lock with the AI review.

## Leaderboard

### `GET /api/leaderboard`
Needs login. Lists only people who switched on "Show me on the leaderboard". Returns
`{ "average": [...], "improved": [...], "minForAverage": 3, "minForImproved": 6, "players": 4 }`.
Each row is `{ rank, name, reviews, average, best, improvement, you }`. `average` needs at least 3 scored reviews. `improved` needs at least 6 and compares the first 3 scores with the latest 3 (only positive changes are listed). At most 20 rows each. Email addresses and code are never returned.

## Admin

### `GET /api/admin/overview`
Admins only (`403 Admins only` for everyone else). Returns `{ totals, byLanguage, bySeverity, perDay, users }`: totals (users, admins, active users in 7 days, reviews, AI reviews, documentation, findings, average score), reviews per language, findings per severity, reviews per day for 14 days, and up to 100 users with review counts. No source code is ever returned.

## Deleting

### `DELETE /api/reviews/:id`
Deletes the review and its findings. If it was the last review of its project, the project is deleted too. Returns `{ "ok": true }`.
