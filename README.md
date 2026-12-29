# AI Code Review Assistant

![CI](https://github.com/DeepakGupta2006/ai-code-review-assistant/actions/workflows/ci.yml/badge.svg)

A web app that reviews your code in two stages. You sign in, paste code or upload files, and a **static analysis** stage runs real linters first. Then an optional **AI review** stage (Google Gemini) explains the problems in plain language. Every review is saved in a searchable history.

> **Live demo:** https://ai-code-review-assistant-one-kappa.vercel.app  
> **Demo video:** _add your video link here_

## Features

- **Accounts:** sign up, log in, log out, forgot and reset password, edit your profile (Supabase Auth).
- **Submit code:** paste code, or upload up to 5 `.js`, `.jsx` or `.py` files (200 KB and 1000 lines each).
- **Static analysis:** ESLint (with security rules), Prettier and jscpd (duplicate code) for JavaScript and TypeScript. Pylint, Bandit and jscpd for Python. cppcheck plus built-in rules for C and C++. Built-in rules plus jscpd for Java, C#, Go, PHP and Rust. Ten languages in total. Results are turned into findings with a severity, a plain explanation and a suggested fix.
- **Complexity metrics and code smells:** lines of code, functions, classes, cyclomatic complexity, nesting depth, function length and parameter count. Anything over the limits becomes a "code smell" finding.
- **Quality score:** 0 to 100 with a grade (Excellent, Good, Needs work, Poor) and a visible calculation.
- **AI review:** a summary, strengths, improvements and extra findings, marked with an AI badge. Runs only when you click the button.
- **Documentation generator:** a README-style document for your code, with preview, raw Markdown, copy and download.
- **Refactoring ideas:** the AI can show up to 3 before/after code examples, with a Copy button.
- **Leaderboard:** optional. Switch it on in your profile to appear in "Best average" and "Most improved". Only your name and scores are shown.
- **Admin dashboard:** admins (set in the database) see usage numbers: users, reviews, languages, severities, reviews per day and a users table. Never any code.
- **Email notifications (optional):** switch on in your profile to get one short email when a review or AI review finishes. Sent through the Brevo API. Off unless the server has the keys.
- **History dashboard:** stats, search, filters (language, score, AI reviewed), sorting, pagination and delete.
- **Dashboard charts:** score over time and findings by severity (plain SVG, with a text version for screen readers).
- **Light and dark themes:** a toggle in the sidebar, remembered in the browser.
- **GitHub login:** "Continue with GitHub" next to email and password (Supabase OAuth).
- **CI:** GitHub Actions runs the server tests, client lint, client tests and the build on every push.
- **Polish:** works on phones, keyboard friendly, skip link, page titles, loading placeholders.

Not included on purpose: GitHub repository URLs and GitHub API features (out of scope for this project).

## How a review works

```mermaid
flowchart LR
  U[Browser: React app] -->|Bearer token| API[Express API on Render]
  API -->|verify token, read and write| DB[(Supabase Postgres and Auth)]
  API -->|1. static tools| T[ESLint, Prettier, Pylint, Bandit, jscpd]
  API -->|2. metrics| M[espree / typescript-estree for JS and TS, Python ast for Python, a bracket-aware scanner for the other languages]
  API -.->|3. on request| G[Google Gemini]
```

1. **Create:** the code is validated and saved. Static tools and the metrics run on a copy of it. **The code is only read, never executed.**
2. **Findings and score** are saved. The score is `100` minus points per finding, with a cap for each severity.
3. **AI review and documentation** run only when you press their buttons. The AI output is checked and repaired before saving. Your code is sent to the AI as data, never as instructions.

## Tech stack

| Part | Technology |
|------|-----------|
| Frontend | React 19, Vite, Tailwind CSS 4 (custom "Midnight and Mint" palette), React Router, Monaco editor, react-markdown |
| Backend | Node 22, Express 5, Multer (uploads), Zod (validation), express-rate-limit |
| Database and auth | Supabase (PostgreSQL and Supabase Auth) |
| Analysis | ESLint, Prettier, jscpd, espree, Pylint, Bandit, Python `ast`, cppcheck, typescript-eslint |
| AI | Google Gemini (REST API) |
| Tests | Vitest, Supertest, Testing Library |
| Hosting | Vercel (frontend), Render (backend, Docker), Supabase (database) |

## Project structure

```
ai-code-review-assistant/
├── client/                 React app
│   ├── src/pages/          Dashboard, NewReview, Report, Profile, auth pages
│   ├── src/components/     Layout, ReviewRow, QualityPanel, AiPanel, DocsPanel, ...
│   ├── src/lib/            api helper, history helpers, titles
│   ├── tests/              Vitest + Testing Library tests
│   └── vercel.json         Single page app rewrite for Vercel
├── server/                 Express API
│   ├── src/app.js          The app (CORS, rate limits, routes)
│   ├── src/index.js        Starts the server
│   ├── src/routes/         reviews.js, history.js
│   ├── src/analysis/       ESLint, Prettier, Pylint, Bandit, jscpd runners
│   ├── src/metrics/        Complexity metrics (JS and Python)
│   ├── src/ai/             Gemini client, prompts, output checks, docs generator
│   └── tests/              Vitest + Supertest tests (fake Supabase and Gemini)
├── supabase/schema.sql     Database tables, security and indexes
├── docs/                   API, database, deployment, test cases, demo script
└── Dockerfile              Backend image (Node + Python + Pylint + Bandit + cppcheck)
```

## Run it on your computer

**You need:** Node.js 22 or newer, Python 3.10 or newer, and a free Supabase project.

1. **Python tools** (for Python reviews): `pip install pylint bandit`. On Windows the server uses the `python` command. Set `PYTHON_CMD` if yours is named differently.
2. **Database:** in Supabase open SQL Editor, paste all of `supabase/schema.sql` and run it.
3. **Server:**
   ```bash
   cd server
   npm install
   cp .env.example .env     # Windows PowerShell: copy .env.example .env, then fill in the values
   npm run dev              # http://localhost:5000
   ```
4. **Client** (second terminal):
   ```bash
   cd client
   npm install
   cp .env.example .env     # Windows PowerShell: copy .env.example .env, then fill in the values
   npm run dev              # http://localhost:5173
   ```

### Environment variables

`server/.env`

| Name | Needed | What it is |
|------|--------|-----------|
| `SUPABASE_URL` | yes | Your project URL |
| `SUPABASE_SECRET_KEY` | yes | The **secret** key. Server only, never in the client |
| `GEMINI_API_KEY` | for AI | From Google AI Studio |
| `BREVO_API_KEY` | for email | Brevo API key (optional). Without it, email is simply off |
| `MAIL_FROM` | for email | The sender address you verified in Brevo |
| `MAIL_FROM_NAME` | no | Sender name, default `AI Code Review` |
| `GEMINI_MODEL` | no | Model name. Defaults to `gemini-3.5-flash-lite` |
| `PORT` | no | Defaults to 5000 |
| `CLIENT_ORIGIN` | in production | Website address(es) allowed to call the API, comma separated. Empty means allow all |
| `PYTHON_CMD` | no | Python command if not `python` / `python3` |
| `RATE_LIMIT_API`, `RATE_LIMIT_CREATE`, `RATE_LIMIT_AI` | no | Change the rate limits |

`client/.env`

| Name | What it is |
|------|-----------|
| `VITE_API_URL` | Address of the API, for example `http://localhost:5000` |
| `VITE_SUPABASE_URL` | Your project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The **publishable** key (safe for browsers) |

Real keys go only in `.env` files, which git ignores. The `.env.example` files stay empty.

## Tests

```bash
cd server && npm test    # 123 tests: API, auth, uploads, AI (fake Gemini), history, metrics, rate limits, CORS
cd client && npm test    # 58 tests: dashboard, report, panels, layout, accessibility helpers
```

No internet or database is needed, because Supabase and Gemini are replaced by fakes in the tests. The manual test cases and sample inputs are in [docs/TEST_CASES.md](docs/TEST_CASES.md).

## Documentation

- [API reference](docs/API.md)
- [Database schema](docs/DATABASE.md)
- [Deployment guide](docs/DEPLOYMENT.md)
- [Test cases and sample inputs](docs/TEST_CASES.md)
- [Demo video script](docs/DEMO_SCRIPT.md)

## Security notes

- Passwords and sessions are handled by Supabase Auth. The API checks the login token on every `/api` route.
- Every query is filtered by the logged-in user, and the database has Row Level Security turned on with no public policies. One user can never see another user's reviews.
- Submitted code is never run. Analysis tools run with a small allowed environment, so they cannot see secret keys.
- AI output is validated and cleaned. Markdown from the AI is rendered without raw HTML, images or `javascript:` links.
- Rate limits protect the heavy routes: 30 reviews and 10 AI or documentation runs per user per 10 minutes.
- Secret keys live only in server environment variables.

## Known limits

- Ten languages are supported (JavaScript, TypeScript, Python, Java, C, C++, C#, Go, PHP, Rust). For Java, C#, Go, PHP and Rust the static stage uses a lighter set of built-in rules, not the language's own full linter, so the AI review matters more there.
- The AI review depends on the Gemini API. On Google's free tier, prompts may be used to improve their products, so do not submit private code.
- On the free hosting plans the backend sleeps after 15 minutes without use and takes about a minute to wake up. Supabase free projects pause after a week of no activity.
- Rate limit counters are kept in memory, so they reset when the server restarts.
