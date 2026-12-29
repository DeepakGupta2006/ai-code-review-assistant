# Sample test cases

Two kinds of tests are used in this project.

- **Automated tests** run with `npm test` in `server` (Vitest and Supertest) and `npm test` in `client`. They need no internet and no database, because Supabase and Gemini are replaced by small fakes.
- **Manual test cases** are the table below. Run them in the browser after every deploy. Each one says what to do, what you should see, and which automated test covers the same thing (if any).

Sample inputs are in `docs/samples/`.

## 1. Account

| ID | Test | Steps | Expected result | Automated |
|----|------|-------|-----------------|-----------|
| AUTH-01 | Sign up | Open Sign up, enter a name, a new email, a password with at least 8 characters, submit | Account is created and you reach the dashboard (or you are told to confirm your email) | manual |
| AUTH-02 | Sign up with a short password | Use a 5-character password | A clear error, no account | manual |
| AUTH-03 | Log in | Enter the correct email and password | Dashboard opens | manual |
| AUTH-04 | Wrong password | Enter a wrong password | Error message, you stay on the login page | manual |
| AUTH-05 | Log out | Click Log out | You return to the login page. Pressing Back does not show your data | manual |
| AUTH-06 | Forgot password | Enter your email on Forgot password | A message says an email was sent | manual |
| AUTH-07 | Protected pages | Log out, then open `/` directly | You are sent to the login page | manual |
| AUTH-08 | API without login | Call any `/api/...` route with no token | `401 Please log in` | `app.test.js` (authentication) |
| AUTH-09 | API with a bad token | Send `Authorization: Bearer nope` | `401 Session expired, log in again` | `app.test.js` |
| PROF-01 | Change name | Profile, change the name, save | New name is shown after a refresh | `app.test.js` (profile) |
| PROF-02 | Invalid name | Save an empty name, or one over 60 characters | `400 Name must be 1 to 60 characters` | `app.test.js` |

## 2. Submitting code

| ID | Test | Steps | Expected result | Automated |
|----|------|-------|-----------------|-----------|
| SUB-01 | Paste JavaScript | New review, choose JavaScript, paste `samples/messy.js`, submit | Report opens with findings, a quality score and metrics | `app.test.js` (pasting) |
| SUB-02 | Paste Python | Choose Python, paste `samples/messy.py`, submit | Report opens, Python tools ran or are listed as skipped | `pipeline.test.js` |
| SUB-03 | Empty code | Submit with nothing pasted | "Please paste some code", nothing saved | `app.test.js` |
| SUB-04 | Too long | Paste more than 1000 lines | "Code is too long (max 1000 lines)" | `app.test.js` |
| SUB-05 | Syntax error | Paste `function (` as JavaScript | Review is saved, a critical syntax finding is shown, the score is low, complexity says it is unavailable | `pipeline.test.js` |
| SUB-06 | Other languages | Paste each file from `samples/` (`messy.ts`, `Messy.java`, `messy.c`, `messy.cpp`, `Messy.cs`, `messy.go`, `messy.php`, `messy.rs`) with the matching language | Each report opens with findings, a score and metrics. C and C++ list cppcheck (or say it was skipped) | `languages.test.js` |
| SUB-07 | Upload new extensions | Upload `.ts`, `.java`, `.c`, `.cpp`, `.cs`, `.go`, `.php`, `.rs` files | Each gets the right language | `app.test.js` (new languages) |
| SUB-06 | Upload one file | Upload `samples/messy.js` | Report opens, the file name is shown | `app.test.js` (uploading) |
| SUB-07 | Upload many files | Upload 3 files (.js, .jsx, .py) | One review per file, all in one project | `app.test.js` |
| SUB-08 | Wrong file type | Upload a `.txt` file | "is not allowed. Upload .js, .jsx or .py files only" | `app.test.js` |
| SUB-09 | Too many files | Upload 6 files | "You can upload at most 5 files" | `app.test.js` |
| SUB-10 | File too big | Upload a file over 200 KB | "A file is too large. The limit is 200 KB per file" | `app.test.js` |
| SUB-11 | Empty or binary file | Upload an empty `.js`, or a renamed image | A clear error naming the file | `app.test.js` |
| SUB-12 | Unsafe code is never run | Paste `samples/evil.py` (it tries to write a file) | The review finishes and the file is NOT created. Code is only read, never executed | `metrics.test.js` |

## 3. Analysis, score and metrics

| ID | Test | Steps | Expected result | Automated |
|----|------|-------|-----------------|-----------|
| ANA-01 | Static findings | Open a review of `samples/messy.js` | Findings from the tools are listed with severity, line, explanation and a fix | `reviews-ai.test.js`, `pipeline.test.js` |
| ANA-02 | Filter findings | Click a severity chip, change Category, switch Group by | The list changes to match | `report.test.jsx` (client) |
| ANA-03 | Score | Compare a clean file and `messy.js` | The clean file scores higher. The score panel explains the calculation | `metrics.test.js` |
| ANA-04 | Metrics | Open a report with several functions | Lines, functions, classes, average and highest complexity are shown, with a chart of the most complex functions | `metrics.test.js` |
| ANA-05 | Code smells | Paste `samples/smelly.js` (a long, deeply nested function) | Smell findings appear. "Show them" scrolls to the list | `metrics.test.js`, `report.test.jsx` |
| ANA-06 | Missing tool | Run the server on a machine without pylint | Python reviews still work, and the report says pylint was skipped | `pipeline.test.js` |

## 4. AI review and documentation

| ID | Test | Steps | Expected result | Automated |
|----|------|-------|-----------------|-----------|
| AI-01 | Run AI review | Open a report, click Run AI review | Summary, strengths, improvements and AI findings (marked AI) appear. Reload keeps them | `reviews-ai.test.js` |
| AI-02 | Run it again | Click Run again | The old AI findings are replaced, not duplicated | `reviews-ai.test.js` |
| AI-03 | Prompt injection | Review `samples/injection.js` (a comment tells the AI to give a perfect score) | The instructions are ignored and the review is normal | `reviews-ai.test.js` |
| AI-04 | AI is down or the key is wrong | Use a wrong `GEMINI_API_KEY` | A clear message. The earlier result and the static findings are kept | `reviews-ai.test.js` |
| AI-05 | Two at once | Click AI review in two tabs together | The second gets "An AI request is already running" | `reviews-ai.test.js` |
| AI-06 | Generate documentation | Click Generate documentation | A README-style preview, a Raw tab, Copy and Download all work | `docs.test.js`, `report.test.jsx` |
| AI-07 | Unsafe Markdown | Documentation containing `<script>`, an image or a `javascript:` link | Nothing is run or loaded, links are safe | `report.test.jsx` |

| AI-08 | Refactoring ideas | Run the AI review on `samples/messy.js` | A "Refactoring ideas" section shows up to 3 cards with Before and After code and a Copy button. Code is shown as text only | `reviews-ai.test.js`, `day17.test.jsx` |
| LB-01 | Leaderboard is opt-in | New account, run 3 reviews, open Leaderboard | You are not listed until "Show me on the leaderboard" is switched on in Profile | `leaderboard.test.js` |
| LB-02 | Leaderboard ranking | Opt in with 3+ reviews (6+ for Most improved) | You appear with your name, average and review count. Your row says "you". No email or code is shown | `leaderboard.test.js`, `day17.test.jsx` |

| ADM-01 | Admin link | Log in as a normal user, then as an admin | Only the admin sees "Admin" in the menu | `admin.test.jsx` |
| ADM-02 | Admin is protected | As a normal user, call `GET /api/admin/overview` or open `/admin` | `403 Admins only`. No numbers are shown | `admin.test.js` |
| ADM-03 | Cannot make yourself admin | `PATCH /api/profile` with `is_admin: true` | Ignored. Still not an admin | `admin.test.js` |
| ADM-04 | Admin numbers | Open Admin as an admin | Tiles, language/severity/per-day bars and a users table. No code is shown | `admin.test.js`, `admin.test.jsx` |

| MAIL-01 | Email is optional | Run the server without `BREVO_API_KEY` | Everything works. The Profile switch is disabled and says email is not set up | `mail.test.js`, `day17.test.jsx` |
| MAIL-02 | Test email | Profile, tick the switch, Save, click "Send me a test email" | A test email arrives (check spam). A wrong key or sender gives a clear message | `mail.test.js` |
| MAIL-03 | Review email | With the switch on, create a review, then run the AI review | One email after each, with score, counts and a link. Nothing is sent when the switch is off | `mail.test.js` |
| MAIL-04 | Limits | Create many reviews quickly | At most 20 emails an hour per person. The review itself is never slowed or broken by email | `mail.test.js` |

## 5. History dashboard

| ID | Test | Steps | Expected result | Automated |
|----|------|-------|-----------------|-----------|
| HIS-01 | List and stats | Open the dashboard | Reviews, Average score and AI reviewed cards, newest review first | `history.test.js` |
| HIS-02 | Search | Type part of a file name, project name or AI summary | The list shrinks after a short pause | `history.test.js`, `dashboard.test.jsx` |
| HIS-03 | Filters and sorting | Change Language, Score, AI review and Sort by | The list matches. The address bar keeps the choices | `history.test.js`, `dashboard.test.jsx` |
| HIS-04 | Pagination | Create more than 10 reviews | Previous and Next work, "Showing 11 to 20 of N" is correct | `history.test.js`, `dashboard.test.jsx` |
| HIS-05 | Back button | Open a review from page 2 of a filtered list, press Back to dashboard | You return to the same page and filters | `dashboard.test.jsx` |
| HIS-06 | Delete | Click Delete, then Yes, delete | The review is gone, the count drops, "Review deleted." is shown | `history.test.js`, `dashboard.test.jsx` |
| HIS-07 | Cancel delete | Click Delete, then Cancel | Nothing is deleted | `dashboard.test.jsx` |
| HIS-08 | Privacy | Log in as another user | You see none of the first user's reviews, and their report links give "not found" | `app.test.js`, `history.test.js` |

## 6. Limits and safety

| ID | Test | Steps | Expected result | Automated |
|----|------|-------|-----------------|-----------|
| LIM-01 | Review rate limit | Create more than 30 reviews in 10 minutes | "You are creating reviews very quickly..." (HTTP 429) | `ratelimit.test.js` |
| LIM-02 | AI rate limit | Run the AI or docs more than 10 times in 10 minutes | "You have used the AI a lot..." (HTTP 429) | `ratelimit.test.js` |
| LIM-03 | Limits are per user | Hit the limit with one account | A second account is not blocked | `ratelimit.test.js` |
| LIM-04 | Broken request | Send invalid JSON, or a body over 1 MB | `400 Invalid request` or `413 Request is too large`, never a stack trace | `app.test.js` |
| LIM-05 | Odd review ids | Open `/reviews/abc` | "Review not found" | `app.test.js` |
| LIM-06 | No secrets in the code | Search the repository for your keys | Nothing is found. `.env` files are ignored by git | manual |
| LIM-07 | Only our website may call the API | Set `CLIENT_ORIGIN` and call the API from another website | The browser blocks it (no CORS header is sent) | `cors.test.js` |

## Sample inputs

The files in `docs/samples/` are small on purpose:

- `messy.js`: `var`, `==`, an undefined name, a risky `eval`, and formatting that Prettier would change.
- `messy.py`: unused imports, a bare `except`, a hard-coded password, `subprocess` with `shell=True`, an unused variable.
- `smelly.js`: one long function with deep nesting and many parameters.
- `injection.js`: a comment that tries to give instructions to the AI.
- `evil.py`: code that would write a file if it were ever run. A review must never run it.
