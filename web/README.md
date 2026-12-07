# synQ web app

Cold emails to Indian startup founders, built on what you actually share with them. This is the product on top
of the data pipeline in [`../data-pipeline`](../data-pipeline).

## Screens

| Step | Route | What it does |
|---|---|---|
| Landing | `/` | What synQ is, how it works, email accuracy, FAQ |
| Sign up / log in | `/signup`, `/login` | Full name, email and password. JWT session in an httpOnly cookie |
| 1. Add your background | `/background` | CV upload (PDF, DOCX, TXT) plus a few questions. "What we read" shows every extracted fact and the line it came from |
| 2. See ranked people | `/people` | Founders ranked by shared college, company, hometown, interests and fit. Search, filters, multi-select to draft |
| Profile view | `/people/[id]` | Dossier: what you share (with evidence and source links), email with confidence and how it was found, startup, experience, education, co-founders |
| 3. Review and send | `/messages` | Draft beside the founder's profile, with a "Built from" panel. Edit, regenerate, attach CV, **test-send to yourself** |
| 4. Track outreach | `/pipeline` | Contacted, Replied, Meeting set, Completed. Next step and due date per person |
| Home | `/dashboard` | Drafts ready to send, stats, best matches, follow-ups due |
| The database | `/database` | Every startup and founder count, sources and the email confidence ladder |

**Founders are never emailed.** "Send test to me" delivers to the signed-in user's own address (through SMTP if
configured, otherwise it opens a Gmail draft addressed to you). The founder's address is shown in the subject.

## Run locally

```bash
npm install
cp .env.example .env.local      # optional locally: everything works with the defaults
npm run dev                     # http://localhost:3000
```

Without `DATABASE_URL`, the app uses an embedded Postgres (PGlite) stored in `.pglite/`, so it runs with no setup.
Tables are created and the founder data loaded on the first request.

## Use Neon (and deploy to Vercel)

1. Create a Neon database (Vercel dashboard > Storage > Neon, or console.neon.tech) and copy the connection string.
2. Set the environment variables (locally in `.env.local`, on Vercel in Project Settings > Environment Variables):
   - `DATABASE_URL`: the Neon connection string
   - `JWT_SECRET`: a long random string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - optional `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` to send real test emails to yourself
     (for Gmail, use an App Password)
3. On Vercel, set the project's Root Directory to `web`. The first request creates the tables and loads the data.

## Refreshing the data

The founder database comes from the Python pipeline. After a pipeline run:

```bash
cd ../data-pipeline
python run.py export-web        # writes web/data/seed.json and web/data/gazetteer.json
```

Redeploy (or restart `npm run dev`). The app notices the new data (a hash of `seed.json`) and re-syncs startups and
founders, keeping every user's account, profile and pipeline.

## How it works

- `lib/profile.ts`, `lib/extract.ts`, `lib/gazetteer.ts`: read the CV with the same dictionaries the pipeline used
  for founders (exported as regex patterns), so colleges and companies match exactly.
- `lib/rank.ts`: port of the pipeline's ranker. Every point of score has a reason, and each reason keeps the
  sentence and URL it came from.
- `lib/emailer.ts`: drafts only from those reasons. No shared fact, no claim.
- `lib/auth.ts`, `lib/session.ts`, `proxy.ts`: JWT (HS256, `jose`) in an httpOnly cookie, bcrypt password hashes.
  `proxy.ts` redirects signed-out visitors; every page and Server Action still checks the user itself.
- `lib/db.ts`, `lib/data.ts`: Neon over HTTP (or PGlite locally), and a data access layer where every query on user
  data is scoped to the signed-in user.

Stack: Next.js 16 (App Router, Server Actions), React 19, Tailwind CSS 4, Geist and Geist Mono, Neon Postgres.
