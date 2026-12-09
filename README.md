# Life Dashboard

One place to see your day: Gmail, Google Calendar, tasks, job applications and PR goals, grouped into a **morning**, **afternoon** and **evening** brief.

| Page | What it shows |
| --- | --- |
| **Today** | The brief for this time of day: schedule (interviews flagged), unread emails from real people, tasks due, job-search progress, upcoming interviews, key dates. The evening brief shows tomorrow plus what you finished today. Optional AI summary via Groq. |
| **Tasks** | Your to-dos. Repeating tasks (weekly QuickBooks timesheet, monthly invoices) jump to their next date when ticked. |
| **Jobs** | Log applications, weekly goal, daily and 8-week charts, status and source breakdown, PR-eligible share. Suggests applications it spots in Gmail confirmation emails. |
| **PR** | Target roles (NOC/TEER), pathways with step checklists (starter set: CEC and Alberta AAIP streams), and an import box for your PR agent's export. |
| **Tracking** | Countdowns (PGWP expiry, passport, language test) and a Canadian Experience Class hours calculator. |

Google access is **read-only**: the app never sends, edits or deletes mail or events.

## Setup (about 20 minutes, once)

### 1. Database (Neon, free)
1. Create a project at neon.tech.
2. Copy the **pooled** connection string into `DATABASE_URL` and the **direct** one into `DIRECT_URL`.

### 2. Google sign-in
1. Go to console.cloud.google.com and create a project (e.g. "Life Dashboard").
2. **APIs & Services → Library**: enable **Gmail API** and **Google Calendar API**.
3. **OAuth consent screen**: choose *External*, fill in the app name and your email, add the scopes `gmail.readonly` and `calendar.readonly`, and add your Gmail address under **Test users**.
4. **Credentials → Create credentials → OAuth client ID → Web application**. Add these redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://YOUR-VERCEL-URL/api/auth/callback/google` (add this once you've deployed)
5. Copy the client ID and secret into `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.

> While the consent screen is in *Testing*, Google expires the sign-in after 7 days, so you'll sign in again weekly. To avoid that, click **Publish app**. For a personal app you can skip Google's verification and accept the "unverified app" warning on your own account.

### 3. Run locally
```bash
cp .env.example .env    # then fill it in
npm install
npm run db:push         # creates the tables
npm run dev             # http://localhost:3000
```

### 4. Deploy to Vercel
1. Import this repo at vercel.com/new.
2. Add every variable from `.env` under **Settings → Environment Variables**.
3. Deploy, then add the production callback URL to your Google OAuth client (step 2.4).
4. On your phone, open the site and choose **Add to Home Screen**. It opens like an app.

### 5. Optional: Groq
Add `GROQ_API_KEY` to get a "Write my brief" button on the Today page, and to have plain-text PR notes organized into roles and pathways on import.

## Notes
- Emails count as "needs reply" when they're unread, in the inbox, from the last 3 days, outside Promotions/Social/Updates/Forums, and not from a no-reply address.
- Calendar events count as interviews when the title or description mentions interview, screening, recruiter, hiring manager, panel, assessment and similar words.
- PR information is a starting point, not advice. Confirm current rules on canada.ca and alberta.ca.
