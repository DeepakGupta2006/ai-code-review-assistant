# Demo video script (3 to 5 minutes)

Aim for **about 4 minutes 40 seconds**. Speak slowly. It is fine to pause while something loads. If you run over 5 minutes, cut the documentation step and the Admin step first.

## Before you record (10 minutes)

- [ ] Open the live site **3 minutes early** so the free backend is awake (UptimeRobot also keeps it awake). Log in once.
- [ ] Keep 3 or 4 good example reviews on the dashboard. Delete obvious test junk.
- [ ] Open these files in a text editor, ready to copy: `docs/samples/messy.js`, `docs/samples/Messy.java`, `docs/samples/messy.c`, and `docs/samples/messy.py`.
- [ ] Run one AI review on `messy.js` **before** recording, so you have a backup if the AI is slow.
- [ ] Turn on the leaderboard switch in Profile, so you appear on the Leaderboard page.
- [ ] Close other tabs, hide bookmarks, turn off notifications, zoom the browser to 110%.
- [ ] **Privacy:** the Admin page lists other people's emails. Show only the number tiles and bars, and do not scroll to the Users table.
- [ ] Recording: Windows Game Bar (press **Win + G**, then the record button, or **Win + Alt + R** to start and stop). Turn the microphone on. It records only the window you are in, so keep the browser active. Videos are saved in `Videos\Captures`.

## Script

| Time | Show on screen | Say (in your own words) |
|------|----------------|-------------------------|
| 0:00 | Login page | "Hi, I'm Deepak. This is my AI Code Review Assistant. You paste code or upload files, and it reviews them in two stages: real static analysis tools first, then an AI explanation." |
| 0:20 | Log in (show the **Continue with GitHub** button) | "Accounts use Supabase Auth, with email login and GitHub login. I'll log in." |
| 0:30 | New review, paste `messy.js`, choose JavaScript | "I'll paste some messy JavaScript with an undefined variable and a risky eval." Click **Review code**. |
| 0:50 | Report: quality score and metrics | "Stage one ran ESLint, Prettier and a duplicate code checker. The result is a score out of 100 with the calculation shown, plus complexity metrics for each function." |
| 1:20 | Findings list: filter by severity, click one | "Every finding has a severity, a plain explanation and a suggested fix. Clicking one highlights the line. I can filter by severity or category." |
| 1:45 | Click **Run AI review** (or show the one you prepared) | "Stage two is the AI review. It only runs when I click, and my code is sent to Google Gemini at that moment." |
| 2:05 | AI summary, suggestions, **Refactoring ideas** (Before and After, Copy button) | "I get a summary, what was done well, what to improve, and refactoring ideas with the old code and the better version side by side. The answer is validated before it is saved, so a bad AI answer cannot break the page." |
| 2:35 | New review, paste `Messy.java`, choose Java, then `messy.c` as C | "It supports ten languages: JavaScript, TypeScript, Python, Java, C, C++, C sharp, Go, PHP and Rust. C and C++ use the cppcheck tool. The other languages use built-in rules plus the duplicate checker." Show both reports quickly (point at the "checked with" line). |
| 3:15 | Dashboard: charts, search, filters | "Every review is saved. The dashboard shows my score over time and findings by severity, and I can search, filter and sort." |
| 3:35 | Click the theme toggle | "There is a dark and a light theme." |
| 3:45 | Leaderboard page | "There is an optional leaderboard. It is off by default, and only shows names and scores, never code or email." |
| 4:00 | Admin page (tiles and bars only) | "Admins get a dashboard with usage numbers. Admin is a flag set in the database, and the server checks it on every request." |
| 4:15 | Phone view (press **Ctrl + Shift + M** in the browser) | "It works on phones too." |
| 4:25 | Back to the README or the GitHub repo | "It is deployed on Vercel and Render with Supabase, has about 280 automated tests and a GitHub Actions pipeline, has rate limits, and my code is never executed, only read." |
| 4:40 | Close | "Thank you for watching." |

## Questions you may be asked

- **Why two stages?** Static tools are fast, free and precise but technical. The AI explains in plain language but can be wrong, so it runs second and on request.
- **Is it safe to run strangers' code?** Their code is never executed. Tools only read it as text, and they run without access to our secret keys.
- **What if the AI is told to ignore its rules inside the code?** The code is passed as data between markers, the rules are in the system prompt, and the answer is validated. There is a test for this (`docs/samples/injection.js`).
- **How is each user's data kept private?** Every query is filtered by the logged-in user, and the database blocks direct public access with Row Level Security.
- **How do you handle so many languages?** JavaScript and Python use their real parsers and linters. C and C++ use cppcheck. For Java, C#, Go, PHP and Rust, a bracket-aware scanner measures functions and complexity, and I wrote rules for common bugs and security problems. I checked the function finders against real tools (the Java compiler's parser, `go/parser`, ctags) on thousands of real files.
- **Why is the leaderboard opt-in?** Because it shows names and scores to other users, so nobody appears unless they switch it on.
- **What would you add next?** GitHub pull request review (out of scope for this project), team workspaces, a queue for long jobs, and caching of repeated reviews.
