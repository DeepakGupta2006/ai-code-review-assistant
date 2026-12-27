# Database schema

PostgreSQL on Supabase. The full SQL is in [`supabase/schema.sql`](../supabase/schema.sql). Run it in the Supabase **SQL Editor**. It is safe to run more than once.

## Relationships

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "has one"
  PROFILES ||--o{ PROJECTS : owns
  PROJECTS ||--o{ REVIEWS : contains
  REVIEWS ||--o{ REVIEW_FINDINGS : has
```

Every foreign key is `on delete cascade`. Deleting a user deletes their profile, projects, reviews and findings. The API deletes a review's project when its last review is removed.

## Tables

### `profiles`
One row per user, created automatically by a trigger when someone signs up.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid, primary key | References `auth.users` |
| `name` | text | From the signup form |
| `email` | text | |
| `created_at` | timestamptz | |

### `projects`
A group of reviews. A pasted review gets its own project. Uploading several files makes one project with several reviews.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid, primary key | |
| `user_id` | uuid, not null | References `profiles` |
| `project_name` | text, not null | `Untitled review` when none was typed |
| `github_url` | text | Unused. GitHub features are out of scope |
| `created_at` | timestamptz | |

### `reviews`
One reviewed file or snippet.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid, primary key | |
| `project_id` | uuid, not null | References `projects` |
| `review_type` | text | |
| `language` | text | `javascript` or `python` |
| `source_code` | text | The submitted code |
| `file_name` | text | Null for pasted code |
| `overall_score` | int | 0 to 100. Null if analysis failed |
| `summary` | text | The AI summary |
| `metrics` | jsonb | `{ "static": {…}, "complexity": {…} }` written together at creation |
| `ai_extras` | jsonb | AI review and docs, see below |
| `created_at` | timestamptz | |

`metrics.static` holds `ran` (tools that ran), `skipped` (tools that could not run, with a reason), `total`, `bySeverity`, or `{ "error": true }`. `metrics.complexity` holds lines of code, function and class counts, average, maximum and file complexity, nesting, and the most complex functions.

`ai_extras` looks like this:

```json
{
  "status": "done",
  "model": "gemini-3.5-flash-lite",
  "ran_at": "2026-12-25T11:07:00Z",
  "strengths": ["…"],
  "improvements": ["…"],
  "docs": { "markdown": "# …", "model": "…", "generated_at": "…" }
}
```

The AI review and the docs are saved side by side and never erase each other.

### `review_findings`
One problem found in a review, from a tool, a code smell check or the AI.

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid, primary key | |
| `review_id` | uuid, not null | References `reviews` |
| `source` | text | `eslint`, `prettier`, `pylint`, `bandit`, `jscpd`, `metrics`, `ai` |
| `severity` | text | `critical`, `high`, `medium`, `low` |
| `issue` | text | Short title |
| `explanation` | text | Plain language |
| `suggested_fix` | text | |
| `file_name` | text | |
| `line_number` | int | Null when not tied to a line |
| `rule` | text | Tool rule id, such as `no-undef` or `B602` |
| `category` | text | For example `security`, `complexity`, `formatting` |

## Security

- **Row Level Security is on for all four tables with no policies.** The public (publishable) key can therefore read and write nothing directly.
- The backend uses the **secret key**, which bypasses RLS, and checks ownership itself: every query is filtered by the logged-in user's id, and another user's review returns `404`.
- The secret key must only ever exist in the server's environment variables.

## Indexes

| Index | Used for |
|-------|---------|
| `projects_user_id_idx` | finding a user's projects |
| `reviews_project_id_idx` | joining reviews to projects |
| `reviews_created_at_idx` | sorting the history |
| `review_findings_review_id_idx` | loading a report's findings |
