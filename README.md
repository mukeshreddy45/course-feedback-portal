# Echo · Course Feedback System Portal

Learners rate each module of their batch; the team sees on live dashboards how every
course, batch, module and trainer is doing. Built for the Techademy take-home assignment.

**Stack:** Next.js (App Router) · React · TypeScript · Tailwind CSS · Supabase (PostgreSQL) ·
Python (pandas, openpyxl) for data cleaning · Recharts · Vercel. Free plans only.

## Build progress

| Stage | What | Status |
|---|---|---|
| 0 | Project setup, home page, deploy pipeline | ✅ |
| 1 | Workbook inspection and cleaning rules | ✅ (see below) |
| 2 | Database tables and access rules (`supabase/migrations`, `/status`) | ✅ |
| 3 | Import and cleaning (Python) | ⏳ |
| 4 | Comment themes (Supabase built-in embeddings) | ⏳ |
| 5 | Learner feedback form (`/feedback`) | ⏳ |
| 6 | Team login and 6 dashboards (`/dashboard/*`), `/data` | ⏳ |
| 7–8 | Testing, docs, final deploy | ⏳ |

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the values (never commit them)
npm run dev                  # http://localhost:3000
```

## Environment variables

See `.env.example`. Real values live only in `.env.local` (ignored by Git) and in
Vercel → Project → Settings → Environment Variables. `SUPABASE_SECRET_KEY` is
server-only and must never get the `NEXT_PUBLIC_` prefix.

## Database (Stage 2)

Run the files in `supabase/migrations/` in order in the Supabase SQL Editor:

1. `001_schema.sql`: tables, keys and rules (ratings 1–5, one response per learner per module,
   module must belong to the learner's batch, lowercase emails)
2. `002_security.sql`: staff allowlist, Row Level Security on every table, explicit grants
   (public: nothing · staff: read all + record actions · server: full)
3. `003_views.sql`: `feedback_enriched` (every clean response joined to learner, batch,
   course, module, trainer) and `table_counts`

`/status` shows live row counts and checks that the public key cannot read any data.

## Workbook findings (Stage 1)

`Course Feedback Sample Data.xlsx` has 4 tabs. Learners (236), Batches (8) and
Batch_Modules (24) are clean. Feedback_Responses has 473 rows with planted issues:

| Issue | Rows | Handling |
|---|---|---|
| Exact or repeated submissions (same learner + module) | 9 older copies | Keep the latest valid response by submission time |
| Emails with spaces or capitals | 5 | Trim + lowercase |
| Misspelled module names (`Javascript`, `seo`, `DeepLearning`, `react`, `Machine learning`) | 5 | Documented alias mapping |
| Mixed date formats (`DD/MM/YYYY HH:MM`, `Mon DD, YYYY hh:mm AM`, `YYYY-MM-DD HH:MM`) | 6 non-standard | Parsed explicitly; DD/MM confirmed (day > 12 in 253 rows, month never > 12); times treated as IST |
| Missing email / unregistered email | 4 / 4 | Rejected with reason |
| Module not in the learner's batch | 3 | Rejected with reason |
| Missing or out-of-range rating | 2 / 2 | Rejected with reason |

Expected result: **473 raw = 449 clean + 15 rejected + 9 duplicates.**
