# Deployment guide

Three free services, in this order: **Supabase** (database, already set up) → **Render** (backend) → **Vercel** (frontend). Then you connect them with two settings.

| Service | Hosts | You will get |
|---------|-------|--------------|
| Render | the Express API in a Docker container (Node, Python, Pylint, Bandit) | `https://<name>.onrender.com` |
| Vercel | the React app | `https://<name>.vercel.app` |
| Supabase | database and login | already running |

Keep a note of the two addresses. You need each one in the other service's settings.

## 0. Before you start

- [ ] All changes are committed and pushed to GitHub (`git status` says clean).
- [ ] `npm test` passes in `server` and in `client`.
- [ ] In Supabase **SQL Editor**, run the newest part of `supabase/schema.sql` (the "Day 14" indexes). It is safe to run the whole file again.
- [ ] You have your three values ready: Supabase **URL**, Supabase **secret key** (server only), Supabase **publishable key**, and your **Gemini API key**.

## 1. Backend on Render

1. Sign in at render.com with GitHub. Allow access to the `ai-code-review-assistant` repository (it works with private repositories).
2. **New** → **Web Service** → choose the repository.
3. Settings:

   | Field | Value |
   |-------|-------|
   | Name | `ai-code-review-api` (any name, it becomes part of the address) |
   | Language | **Docker** |
   | Branch | `main` |
   | Root Directory | leave **empty** |
   | Dockerfile Path | `./Dockerfile` (the default) |
   | Instance Type | **Free** |
   | Health Check Path (under Advanced) | `/health` |

4. **Environment variables** (Advanced, or the Environment tab):

   | Key | Value |
   |-----|-------|
   | `SUPABASE_URL` | your Supabase project URL |
   | `SUPABASE_SECRET_KEY` | your Supabase **secret** key |
   | `GEMINI_API_KEY` | your Gemini key |
   | `GEMINI_MODEL` | optional, leave out to use the default |
   | `PORT` | `10000` |
   | `CLIENT_ORIGIN` | `http://localhost:5173` for now. You will change it in step 3 |

5. **Create Web Service.** The first build takes several minutes because it installs Python and the analysis tools. Watch the logs. It is ready when you see `Server running on http://localhost:10000` and the service says **Live**.
6. Open `https://<your-name>.onrender.com/health`. You should see `{"ok":true}`. Copy this address.

The Render and Vercel screens change from time to time. If a field is named a little differently, look for the same idea.

## 2. Frontend on Vercel

1. Sign in at vercel.com with GitHub. **Add New** → **Project** → import the repository.
2. Settings:

   | Field | Value |
   |-------|-------|
   | Framework Preset | **Vite** |
   | Root Directory | **`client`** (click Edit and choose the folder) |
   | Build Command | `npm run build` (default) |
   | Output Directory | `dist` (default) |

3. **Environment Variables:**

   | Key | Value |
   |-----|-------|
   | `VITE_API_URL` | your Render address, for example `https://ai-code-review-api.onrender.com` (no slash at the end) |
   | `VITE_SUPABASE_URL` | your Supabase project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | your Supabase **publishable** key |

   Never put the secret key here. Anything starting with `VITE_` is visible to everyone who opens the site.
4. **Deploy.** When it finishes, copy your address, for example `https://ai-code-review-assistant.vercel.app`.

`client/vercel.json` already makes refreshing a page like `/reviews/123` work. Variables are baked in at build time, so if you change one later you must **Redeploy**.

## 3. Connect them

**a) Tell the backend which website may call it.** In Render, open the service → **Environment** → set `CLIENT_ORIGIN` to your Vercel address, exactly, with `https://` and **no slash at the end**. Save. Render redeploys by itself. To allow more than one address, separate them with a comma.

**b) Tell Supabase where login emails should send people.** In Supabase open **Authentication** → **URL Configuration**:

- **Site URL:** your Vercel address.
- **Redirect URLs:** add `https://your-app.vercel.app/**` and keep `http://localhost:5173/**` for working locally.

Without this, the confirmation and password reset emails send people to `localhost`.

## 4. Check that it works

Open your Vercel address and go through this list:

- [ ] The login page opens, and refreshing `/login` does not give a 404.
- [ ] Sign up or log in. The first request can take about a minute because the free backend is waking up.
- [ ] New review → paste `docs/samples/messy.js` → Review code. Findings and a score appear.
- [ ] New review → Python → paste `docs/samples/messy.py`. The report says Pylint and Bandit ran (not "skipped").
- [ ] Run AI review. A summary appears. Reload the page and it is still there.
- [ ] Generate documentation, then Download.
- [ ] The dashboard shows the reviews. Search, filters and delete work.
- [ ] Open a report and refresh the browser. The report loads again.
- [ ] Forgot password: the email link opens your Vercel address, not localhost.
- [ ] Open the site on your phone.

Then put the Vercel address and the video link at the top of `README.md`, commit and push.

## Troubleshooting

| What you see | Why and what to do |
|--------------|--------------------|
| Red "CORS" error in the browser console | `CLIENT_ORIGIN` on Render does not match your Vercel address exactly. Check `https`, spelling and no trailing slash. Wait for the redeploy |
| "Failed to fetch" on the first click | The free backend is asleep. Wait a minute and try again |
| Every request says "Session expired" or 401 | The client and the server use **different** Supabase projects, or the wrong key type. URL and keys must come from the same project |
| Page refresh gives a Vercel 404 | Root Directory is not `client`, or `client/vercel.json` is missing from the repository |
| Python reviews say Pylint or Bandit was skipped | Check the Render build log for the `pip install pylint bandit` step. Redeploy |
| Build fails on Render | Open the build log. Most often a typo in an environment variable name or a missing file in the repository |
| Build fails on Vercel | Run `npm run build` in `client` on your computer to see the same error |
| AI says it is not configured | `GEMINI_API_KEY` is missing on Render |
| AI says the model name is not accepted | Remove `GEMINI_MODEL` on Render, or correct the name |
| Emails never arrive | Supabase's built-in email service is very limited and only sends to people in your Supabase team. Use your own email for the demo account |
| Env variable changed on Vercel but nothing changed | Redeploy. `VITE_` values are fixed at build time |

## Free plan behaviour to know before the demo

- **Render** puts a free service to sleep after 15 minutes without traffic, and waking takes about a minute. **Open the site two or three minutes before you record or present.** Free services also have 750 instance hours per month and files do not survive a restart (our app stores nothing on disk).
- **Supabase** free projects pause after about a week with no activity. Log in once the day before. If the project is paused, restore it from the Supabase dashboard.
- **Gemini** free tier has daily limits and may use prompts to improve Google products. Use only sample code in the demo.
- Rate limit counters live in memory and reset whenever Render restarts the server.

## Giving the mentor access

The repository is private. In GitHub open **Settings** → **Collaborators** → **Add people** and add your mentor, or make it public if they ask. Before making it public, run `git log -p --all -S"sb_secret"` and `git log -p --all -S"AIza"` to be sure no key is in the history. Those keys were rotated, but check anyway.

## Updating after launch

Push to `main`. Render and Vercel both rebuild automatically. If you only changed docs, nothing breaks, but both will still rebuild.

## 7. Turn on "Continue with GitHub" (optional)

1. On GitHub open **Settings** → **Developer settings** → **OAuth Apps** → **New OAuth App**.
2. Application name: `AI Code Review Assistant`. Homepage URL: your Vercel address.
3. **Authorization callback URL:** copy it from Supabase (**Authentication** → **Sign In / Providers** → **GitHub**). It looks like `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.
4. Click **Register application**, then **Generate a new client secret**.
5. Paste the **Client ID** and **Client secret** into the GitHub provider in Supabase, switch it on, and save.
6. The client secret goes only into Supabase. Never put it in the repo or in a `VITE_` variable.

## 8. Turn on email notifications (optional)

Email is sent through Brevo (free, 300 emails a day). Render's free plan blocks normal SMTP, so the HTTPS API is used.

1. Create a free account at brevo.com.
2. In Brevo open **Senders, domains & dedicated IPs**, then **Senders**, then add a sender with your own email address and confirm the email Brevo sends you. (Gmail addresses work but may land in spam. A domain you own is better.)
3. Open **SMTP & API**, then **API keys**, and create a key. Copy it once.
4. In Render, open your service, **Environment**, and add:

   | Name | Value |
   |------|-------|
   | `BREVO_API_KEY` | the Brevo key |
   | `MAIL_FROM` | the sender address you verified |

5. Render redeploys. In the app open **Profile**, tick "Email me when a review is finished", Save, then click "Send me a test email".

The key goes only in Render (and in `server/.env` on your own computer). Never put it in the repository, in Vercel, or in a `VITE_` variable.
