# DayBrief

One screen for the day: Gmail, Google Calendar, tasks, job applications and Canadian PR goals, grouped into a **morning**, **afternoon** and **evening** brief.

**[Try the live demo →](https://daybrief-omega.vercel.app/demo)** No sign-in needed. It loads made-up data, which is wiped after 24 hours.

![Morning brief](docs/today-morning.png)

<!-- GIF placeholder: record a 10–15 second walkthrough (morning brief → tick a task → log an application) and save it as docs/walkthrough.gif -->
<!-- ![Walkthrough](docs/walkthrough.gif) -->

## Why I built it

Every morning I checked Gmail, then Calendar, then a notes file of invoices and timesheets, then a spreadsheet of job applications. This app pulls all of that into one brief that changes with the time of day:

- **Morning:** what's coming today, who needs a reply, what's due.
- **Afternoon:** what's left of today.
- **Evening:** tomorrow's schedule, plus what you finished today.

## Features

| Page | What it does |
| --- | --- |
| **Today** | The brief for this time of day: schedule with interviews flagged (the event happening now stands out and the list moves on by itself through the day, with a now-line between events), unread mail from real people (newsletters and no-reply senders filtered out), tasks due, job-search progress, upcoming interviews and key dates. A **habit tracker** for coding, Java, DSA, French and anything else I add from the card: tick one off with a tap, tap again (or Undo) to fix a mis-tap, and open any habit for its last five weeks, best streak and total days. Job applications count from the Jobs log and opening DayBrief counts on its own. Weekends can be set not to break a streak. An optional AI summary is written by Groq. |
| **Tasks** | To-dos with categories. A repeating task, like the weekly QuickBooks timesheet or a monthly invoice, moves to its next date when you tick it. |
| **Jobs** | Job-search analytics built from Gmail, with no forms. It reads application confirmations from LinkedIn, Indeed, Glassdoor, Greenhouse, Lever, Workday, Ashby, iCIMS, SmartRecruiters and company portals, merges duplicates, and updates each status from replies (rejection, assessment, interview, offer). Shows reply and interview rates, days to first reply, a funnel, results by platform and the last 12 weeks. Emails it can't read clearly are flagged to fix in one step. |
| **Routines** | Scheduled jobs that replaced my ChatGPT scheduled tasks. A **daily job search** (Mon–Sat, 8 a.m.) asks JSearch (Google for Jobs, which covers LinkedIn, Indeed, Glassdoor and company sites) for recent postings for each role group in an editable search profile, in Calgary and remote across Canada, then scores each posting: priority tier, a possible NOC code and TEER, salary against my floor, direct employer or agency, and skills in the description. Postings with no listed salary or an unclear PR fit go in a separate "Check these" list instead of being dropped; jobs I already applied to and duplicates are left out. A **weekly admin review** (Sat, Sun, Mon) sorts the week's Gmail into categories and lists threads still waiting on a reply, each one click from becoming a task. A **Sunday career check-in** counts the week against my goal, lists follow-ups due and writes three priorities. Each routine can be run now, turned off or rescheduled. |
| **PR** | Target roles (NOC/TEER) and pathway checklists: Canadian Experience Class and the Alberta AAIP streams. Paste in an export from your PR agent to import it. |
| **Topics** | What I want to study, tagged with a streak (French, DSA practice, Coding, Java). Paste a list and each line becomes a topic. Striking one through counts that streak for the day, and each streak on Today shows its next topic to strike off. |
| **Resources** | My shortcuts grouped by category: French learning, Developer Hub (Vercel, GitHub, Neon, Supabase), Learning Hub (Notion, AlgoMaster, NeetCode, LeetCode) and the startup apps I'm building. Categories are free text, so a new one starts a new group. |
| **Prompts** | The ChatGPT prompts I reuse, searchable by word and category. Copy one, or open a new ChatGPT chat with it filled in. |
| **Tracking** | Countdowns (PGWP expiry, passport, language test) and a Canadian Experience Class hours calculator. It applies the real rules: 30 h/week cap, 3-year window, no self-employed, student or TEER 4–5 work. |

The sidebar works like Supabase's: expanded, collapsed to icons, or expanding on hover over the page, and it remembers your choice. The avatar menu holds the Light, Dark or System theme and sign-out.

Google access is **read-only**. The app never sends, edits or deletes mail or events.

| | |
| --- | --- |
| ![Evening brief, dark mode](docs/today-evening-dark.png) | ![Jobs](docs/jobs.png) |
| ![PR](docs/pr.png) | ![Tracking](docs/tracking.png) |
| ![Job leads from the daily search](docs/leads.png) | ![Routines](docs/routines.png) |

<p align="center"><img src="docs/phone-afternoon.png" alt="Afternoon brief on a phone" width="320"></p>

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router, Server Components, Server Actions, streaming Suspense), React 19, TypeScript |
| UI | shadcn/ui on Radix, Tailwind CSS 4, Recharts, next-themes (dark mode), sonner |
| Auth | Auth.js v5 with Google (read-only Gmail and Calendar scopes) |
| Data | Serverless Postgres on Neon (added through Vercel Storage), Prisma |
| Validation | Zod on every form and import |
| AI (optional) | Groq (Llama 3.3 70B) for briefs and for turning plain-text PR notes into structured data |
| Testing | Vitest (unit), Playwright (end-to-end, desktop and phone), axe-core (WCAG 2.2 AA) |
| CI / hosting | GitHub Actions, Vercel, Vercel Analytics and Speed Insights |

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|"page request + encrypted session cookie"| MW[Middleware: session or demo cookie]
  MW --> RSC[Server Components: one Suspense section per card]
  B -->|form posts| SA[Server Actions + Zod]
  RSC --> Q[Queries scoped by ownerId]
  SA --> Q
  Q --> PG[(Neon Postgres)]
  RSC --> G[Google adapter]
  G -->|"server-only access token, refreshed when expired"| GAPI[Gmail + Calendar REST APIs]
  G -.->|demo mode| DD[Generated demo data]
  SA -.->|optional| GR[Groq API]
```

**Gmail job sync.** `lib/job-mail.ts` classifies an email (confirmation, rejection, interview, assessment, offer or noise) and reads company, role and platform with per-platform patterns; Groq fills in the ones it can't read, when a key is set. `lib/job-sync.ts` runs as a server action in batches of 25 so each request stays short. The first run reads 6 months back; later runs read only new mail. Every email read is recorded so it's never processed twice. Only the extracted fields are stored, never email text. A status you set by hand is never overwritten.

Each card on the Today page is its own Suspense boundary. A slow Gmail call doesn't hold up the tasks or the job stats: each card streams in as soon as its data is ready.

## Decisions and trade-offs

**Auth.js instead of a hosted auth service.** The app needs Google *API* access, not just a login. Auth.js returns Google's refresh token directly, so I refresh access tokens myself in a few lines. That keeps the database provider to one job (Postgres), so it can be swapped without touching sign-in.

**Neon for the database.** It's plain Postgres that sleeps when idle and wakes on the next request. A portfolio demo can sit untouched for weeks and still load for the next visitor, without anyone restoring a paused project by hand.

**Google tokens never reach the browser.** They live in Auth.js's encrypted, httpOnly cookie. The `session` callback strips them out, so `useSession()` can't leak them, and server code reads them through a `server-only` module. For routines to read Gmail while I'm signed out, the refresh token is also stored in Postgres, encrypted with AES-256-GCM under a key derived from `AUTH_SECRET` (so a database copy alone can't use it). One switch on the Routines page turns that off and deletes it.

**Scheduling on the Hobby plan.** Vercel Cron calls `/api/cron` twice a day with a secret header, and the endpoint runs whatever routines are due. Each routine claims its day with a conditional update, so two overlapping ticks can't run it twice. Hobby crons can fire anywhere within their hour, so opening the app also runs anything that's due and missed. That keeps the schedule editable to any day and time without paying for minute-level cron.

**A job-data API instead of scraping.** LinkedIn and Glassdoor have no public job-search API and forbid scraping. JSearch reads Google for Jobs, which already gathers LinkedIn, Indeed, Glassdoor and company postings, and its free plan allows 200 searches a month. So the search is budgeted: each search is one plain title, priority-1 role groups run every time, the other groups take turns, and each group remembers the last title it searched and goes on to the next one, so every title gets searched in order and none are skipped, and the searches left (read from the API's rate-limit headers) are spread over the days until they renew. The NOC/TEER label is shown as a guess (from the title, or from the duties when Groq is on), because real eligibility depends on the duties.

**Read-only scopes.** `gmail.readonly` and `calendar.readonly` are enough to build a brief. Asking for less makes the consent screen less alarming and lowers the risk if something goes wrong.

**Every row has an owner.** Each table has an `ownerId`, and every query and mutation filters on it (`updateMany`/`deleteMany` with `ownerId`, never update-by-id alone). Signed-in users and demo visitors share one code path, and no one can touch someone else's rows.

**A demo that's the real app.** `/demo` creates a short-lived owner ID in an httpOnly cookie and seeds sample data dated around today, so the briefs always look current. Gmail and Calendar are swapped for generated data. Demo sessions expire after 24 hours, are capped at 500 at a time and 150 rows each, and the AI features are turned off in the demo so visitors can't spend my API quota.

**Dates are stored as local `YYYY-MM-DD` strings.** "Due today" means today in Alberta, not in UTC. Plain date strings avoid a whole class of off-by-one bugs around midnight and daylight saving. The time zone is set by one env var.

**Validation at the edge of every action.** Server Actions are public endpoints, so each one parses its input with Zod. Links must be `https://`, so `javascript:` URLs can't be stored. Unknown select values fall back to safe defaults.

**Remounting the Today page per brief.** Switching between briefs sometimes did nothing: React kept waiting on the old page's streamed sections. Giving `<main>` a `key` per brief makes each switch a fresh tree. I found this through a Playwright test that kept failing, reproduced it in about 1 of every 5 tries with a script, then confirmed the fix with 0 failures in 105 tries.

## Quality

- **120 unit and integration tests:** streaks (weekends off, best run), topic lists pasted from anywhere, the live now-line on the schedule, routine scheduling and its once-a-day claim, lead scoring (role groups, NOC guesses, salary and PR checks, agencies, duplicates), the job search against a fake JSearch, the weekly review against a fake Gmail, refresh-token encryption, date math in a fixed time zone, repeating-task scheduling, CEC hour rules, Gmail parsing and filtering, job-email classification for each platform, the full Gmail job sync against a fake inbox and a real database, brief templates, validation and demo data.
- **19 end-to-end tests** run on the demo against a production build. They cover all three briefs, adding and ticking tasks (also from Today), ticking, unticking and adding a habit, striking a topic through to count its streak, adding a resource link, saving, searching and copying a prompt, job analytics, adding an application by hand, fixing one the Gmail reader flagged, saving a lead and marking it applied, routines and the search profile, the cron endpoint refusing calls without its secret, PR import, tracking, sign-out from the demo, and the phone layout.
- **Accessibility:** every page is checked with axe for WCAG 2.2 A/AA in light and dark mode. Other a11y work: a skip link, real headings on every card, labelled controls, controls at least 36 px tall on phones (WCAG 2.2 asks for 24 px), and a reduced-motion setting.
- **CI** runs lint, typecheck, unit tests, build and end-to-end tests against a Postgres service on every push and pull request.

### Lighthouse

Measured with Lighthouse 12 (default mobile emulation with throttling) against `next start` on a local build, not the Vercel deployment:

| Page | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- |
| Sign in | 94 | 100 | 100 | 100 |
| Today (demo) | 77 | 100 | 100 | n/a* |
| Jobs (demo) | 81 | 100 | 100 | n/a* |

\* Signed-in pages are deliberately blocked in `robots.txt`, so Lighthouse marks them as not crawlable.

## Run it yourself

### 1. Database: Neon via Vercel
1. Import the repo into Vercel.
2. In the project, go to **Storage → Create Database → Neon** (Free plan) and connect it to the project. Leave "Create database branch for deployment" unticked. Vercel adds `POSTGRES_PRISMA_URL` and `POSTGRES_URL_NON_POOLING` for you, plus extras the app ignores.
3. Create the tables: click **Open in Neon**, go to **Postgres database → SQL Editor** (Neon's own editor, which runs the whole script at once), paste the contents of [`prisma/setup.sql`](prisma/setup.sql) and click **Run**. (Or, from your computer: `vercel env pull .env`, then `npm run db:push`.)

### 2. Google OAuth
1. In Google Cloud Console, create a project and enable the **Gmail API** and **Google Calendar API**.
2. Set up the **OAuth consent screen**: External, in Testing mode, with your own Google account added as a test user.
3. Create an **OAuth client ID** (Web application) with these redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://daybrief-omega.vercel.app/api/auth/callback/google`
4. Put the client ID and secret in `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.

### 3. Environment variables
Copy `.env.example` to `.env` and fill it in. Add the same values in Vercel → Settings → Environment Variables.

| Variable | Required | Notes |
| --- | --- | --- |
| `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING` | yes | Filled in by the Neon integration |
| `AUTH_SECRET` | yes | `npx auth secret` |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | yes | From step 2 |
| `ALLOWED_EMAIL` | recommended | Only this Google account can sign in with Google. If it's empty, any account can sign in, each with its own separate data |
| `TIME_ZONE` | no | Defaults to `America/Edmonton` |
| `GROQ_API_KEY`, `GROQ_MODEL` | no | Turns on AI briefs and plain-text PR import |
| `JSEARCH_API_KEY` | for the job search | RapidAPI key, subscribed to JSearch's free Basic plan |
| `CRON_SECRET` | for routines on schedule | Any long random string (`openssl rand -base64 32`). Vercel Cron sends it with each call |

### 4. Develop and test
```bash
npm install
npm run dev
```
```bash
npm run lint && npm run typecheck && npm test
```
```bash
npm run build && npm run test:e2e
```

Vercel Analytics and Speed Insights load only on Vercel, so local runs send nothing.

## What I'd build next

- **Push or email the brief:** a Vercel Cron job that sends the morning brief at 7 a.m.
- **Reply drafts:** with an extra, opt-in scope, draft (never send) replies to the emails that need one.
- **Calendar write-back:** turn an interview email into a calendar event with one click.
- **Invoice amounts and totals:** track what's been billed and paid per contractor project.
- **Job pipeline board:** drag applications between statuses, with time-in-stage analytics.
- **Publish the Google app:** in Testing mode Google refresh tokens expire after 7 days, so Gmail-based routines need a fresh sign-in each week until the OAuth app is published.
- **Offline-first PWA:** cache the last brief so it opens instantly on the phone.
