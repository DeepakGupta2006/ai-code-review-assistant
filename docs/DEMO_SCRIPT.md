# Demo video script (3 to 5 minutes)

Aim for **about 4 minutes 30 seconds**. Speak slowly. It is fine to pause while something loads.

## Before you record (10 minutes)

- [ ] Open the live site **3 minutes early** so the free backend is awake. Log in once.
- [ ] Use a fresh account or delete old test reviews so the dashboard looks clean. Keep 3 or 4 good examples.
- [ ] Have `docs/samples/messy.js` and `docs/samples/messy.py` open in a text editor, ready to copy.
- [ ] Run one AI review **before** recording, so you have a backup if the AI is slow.
- [ ] Close other tabs, hide bookmarks, turn off notifications, zoom the browser to 110%.
- [ ] Recording tools: Windows Game Bar (Win + G), OBS Studio, or Loom. Record at 1080p with your voice.

## Script

| Time | Show on screen | Say (in your own words) |
|------|----------------|-------------------------|
| 0:00 | Login page | "Hi, I'm Deepak. This is my AI Code Review Assistant. You paste code or upload files, and it reviews them in two stages: real static analysis tools first, then an AI explanation." |
| 0:20 | Sign up or log in | "Accounts use Supabase Auth, with sign up, login, logout and forgot password. I'll log in." |
| 0:35 | New review, paste `messy.js`, choose JavaScript | "I'll paste some messy JavaScript. It has an undefined variable, a risky eval and old style code." Click **Review code**. |
| 0:55 | Report: quality score and metrics | "Stage one ran ESLint, Prettier and a duplicate code checker. The result is a quality score out of 100 with the calculation shown, plus complexity metrics for every function." |
| 1:30 | Findings list: filter by severity, click one | "Every finding has a severity, a plain explanation and a suggested fix. Clicking one highlights the line in the code. I can filter by severity or category." |
| 2:00 | Click **Run AI review** | "Stage two is the AI review. It only runs when I click, and my code is sent to Google Gemini at that moment." Wait for it. |
| 2:25 | AI summary, strengths, improvements, AI badge on findings | "I get a summary, what was done well, what to improve, and extra findings marked with an AI badge. The output is validated before it is saved, so a bad AI answer cannot break the page." |
| 2:55 | Click **Generate documentation**, show preview, Markdown tab, Download | "It can also write documentation for the code. I can preview it, see the raw Markdown, copy it or download it." |
| 3:20 | New review → Python, paste `messy.py` | "Python works the same way, using Pylint and Bandit for security issues." Show the report briefly. |
| 3:45 | Dashboard: stats, search, filters, sort | "Every review is saved in my history. I can search, filter by language, score or AI review, sort, and page through results." |
| 4:10 | Delete a review (confirm) | "Deleting asks for confirmation first." |
| 4:20 | Phone view (browser device toolbar) or quick slide | "It works on phones too. It is deployed on Vercel and Render with Supabase, has over 180 automated tests, rate limits, and my code is never executed, only read." |
| 4:40 | Close | "Thank you for watching." |

## Questions you may be asked

- **Why two stages?** Static tools are fast, free and precise but technical. The AI explains in plain language but can be wrong, so it runs second and on request.
- **Is it safe to run strangers' code?** Their code is never executed. Tools only read it as text, and they run without access to our secret keys.
- **What if the AI is told to ignore its rules inside the code?** The code is passed as data between markers, the rules are in the system prompt, and the answer is validated. There is a test for this (`docs/samples/injection.js`).
- **How is each user's data kept private?** Every query is filtered by the logged-in user, and the database blocks direct public access with Row Level Security.
- **What would you add next?** More languages, GitHub repository import (out of scope for now), a queue for long jobs, and caching of repeated reviews.
