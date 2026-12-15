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
| 3 | Import and cleaning (`scripts/`, Python) | ✅ |
| 4 | Comment themes (`supabase/functions/tag-comments`, built-in gte-small) | ✅ |
| 5 | Learner feedback form (`/` and `/feedback`) | ✅ |
| 6 | Team login and 6 dashboards (`/dashboard/*`), `/data` | ✅ |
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
4. `004_comment_themes.sql`: comment themes (Stage 4)
5. `005_dashboards.sql`: dashboard functions (Stage 6)
6. `006_fixes.sql`: fixes found in testing (staff read access to `theme_examples`)
7. `007_learner_sync.sql`: log for the enrolment-system learner sync (add-on)
8. `008_programme_sync.sql`: programme details on batch modules, trainer saved per response, programme sync (add-on)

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

## Import and cleaning (Stage 3)

The original workbook is kept unchanged in `data/`. All cleaning is done by code:

| File | What it does |
|---|---|
| `scripts/cleaning_rules.py` | One small function per rule: `normalise_email`, `fix_module_name`, `parse_timestamp`, `check_rating`, `clean_comment` |
| `scripts/import_workbook.py` | Reads the 4 tabs → loads reference tables → cleans and validates every row (all reasons recorded) → removes duplicates (latest response kept) → writes raw, rejected and clean rows to Supabase via its API → logs the run → re-counts in the database and stops on any mismatch |
| `scripts/test_cleaning_rules.py` | Checks each rule against the messy values found in the workbook |

Run it (Anaconda Prompt, from the project folder):

```bash
conda create -n echo python=3.11 -y
conda activate echo
pip install -r scripts/requirements.txt
python scripts/test_cleaning_rules.py           # 27 checks
python scripts/import_workbook.py --dry-run     # clean only, CSV copies in data/output
python scripts/import_workbook.py               # write to Supabase (needs .env.local)
```

`.env.local` needs `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` (see `.env.example`).
Re-running is safe: only historical rows are replaced; portal submissions are never touched,
and a portal submission wins over an older historical row for the same learner and module.

**Module alias mapping.** Names are matched on a key made of lowercase letters and digits only,
so `Javascript`, `seo`, `DeepLearning`, `react` and `Machine learning` resolve to the official
names. The mapping lives in the `module_aliases` table, with a note listing each variant seen.
Unknown names are rejected, never guessed.

### Assumptions
- Dates without a time zone are Indian Standard Time.
- `DD/MM/YYYY` (confirmed by the data, see Stage 1).
- A duplicate is the same learner + module. The latest submission time wins; exact copies keep the later row.
- Rows are validated before de-duplication, so an invalid later submission never replaces a valid earlier one.
- A row failing several checks lists every reason.

## Comment themes (Stage 4)

Each comment is tagged with up to two themes from a fixed checklist, using Supabase's built-in
**gte-small** embedding model inside an Edge Function. No external AI service is called, so
learner comments never leave Supabase.

- **Checklist** (`themes`): *improve*: Pace, Practice, Audio/Tech, Recordings, Punctuality,
  Doubt handling, Content, Explanation, Language, Other · *liked*: Clear explanations,
  Interactive, Hands-on practice, Live coding, Real-world examples, Quizzes, Notes & slides,
  Doubt solving, Other.
- **How:** each theme's description and example sentences (`theme_examples`) and each comment
  are turned into meaning vectors. A comment gets the theme with the closest example. A second
  theme is kept when it scores within `second_margin` of the first, and anything below
  `min_score` becomes **Other**, so nothing is guessed.
- **Stored beside the data:** `comment_themes` (response, box, rank 1–2, theme, score). The
  original comments are never changed.
- **Review:** `select * from comment_theme_summary;` lists every distinct comment with its
  theme(s) and scores.
- **Run the backfill:** `python scripts\\run_backfill.py` (calls the function in small batches until done; needs `TAG_COMMENTS_TOKEN` in `.env.local`).
- **Tune:** `update theme_settings set min_score = 0.85;`, then `delete from comment_themes;`,
  then run the backfill again.

Deploy: Supabase → Edge Functions → Deploy a new function → name `tag-comments` → paste
`supabase/functions/tag-comments/index.ts` → Deploy. Backfill: Test with body
`{"mode":"backfill"}` and header `x-echo-token: <TAG_COMMENTS_TOKEN>`, repeating until
`"status": "done"`. Access is a private token: a long random value stored as an Edge Function
secret (`TAG_COMMENTS_TOKEN`) and in Vercel (server only). Keep "Verify JWT with legacy secret"
**off** in the function's Settings; the token check replaces it.

### Known limits
- gte-small is trained on English; mixed-language comments may land in **Other** (still shown in full).
- Themes describe what a comment is *about*. Whether it's praise or a problem comes from the
  box it was typed in.

## Learner feedback form (Stage 5)

`/` (and `/feedback`) opens straight on the form; there is no team link for learners.

1. The learner enters their registered email. `/api/learner` (server) cleans it with the same rule
   as the import and returns only name, batch, course and the batch's modules with their trainers.
   An unknown email gets exactly *"This email is not registered."*
2. The dropdown lists only that batch's modules. Rated ones show **Submitted** and cannot be picked.
   Choosing a module shows its trainer. `?module=React` pre-selects a module (for reminder links).
3. Four 1–5 star ratings (keyboard and screen-reader friendly, named levels) and two optional comments
   with quick-tap phrases from common past feedback.
4. `/api/feedback` re-checks everything on the server (Zod rules shared with the browser), confirms
   the module belongs to the learner's batch, and saves to `feedback_responses` (`source = portal`).
   Duplicates are stopped three times: the locked dropdown, the server check, and the database's
   unique rule. After replying, the server asks `tag-comments` to tag the new comments.
5. A thank-you screen offers the next unrated module. "Finish" clears the form for the next person.

**Privacy:** the browser never talks to the database and never receives phone numbers or other
learners' data. Nothing is saved on the device.

## Team dashboards (Stage 6)

**Sign in:** `/login` (Supabase Auth, email + password). Public sign-up is off. An account
only sees data if it is on the `staff` list:

```sql
-- after creating the user in Supabase → Authentication → Users (Auto Confirm)
insert into staff (user_id, full_name) values ('<user uid>', 'Name');
```

`middleware.ts` sends anyone who is not signed in from `/dashboard/*`, `/data` and `/status`
to `/login`. The pages query the database **as the signed-in employee**, so the access rules
apply to every chart and table.

| Page | What it shows |
|---|---|
| `/dashboard` | Responses, average Teaching / Content / Pace / Overall, rejected records, week-by-week average overall. Updates live (Supabase Realtime) |
| `/dashboard/batches` | Averages per batch; response rate per batch-module (unique learners who responded ÷ learners in batch × 100), **Low Response** below 50% |
| `/dashboard/pending` | Choose batch + module → learners who have not responded (name, email, phone, batch, module, status) + copy reminder message |
| `/dashboard/modules` | One module across every batch: trainer, 4 averages, responses, and the gap between batches |
| `/dashboard/trainers` | One trainer: averages, weekly trend, by batch, by module, all comments |
| `/dashboard/attention` | Batch-modules with average overall below 3, with comments and **Action taken** + note (saved, with history) |
| `/data` | Read-only clean responses, rejected records (original values + reasons) and removed duplicates |

**Filters:** course, batch, trainer and date range on every dashboard, kept in the address bar.
Calculations are SQL functions (`supabase/migrations/005_dashboards.sql`) on the clean data.

**Operations note:** re-running the workbook import replaces historical rows, which also removes their comment themes. Run `python scripts\\run_backfill.py` afterwards to re-tag them. Portal submissions and their themes are untouched.

**Assumptions:** weeks start Monday (IST). The rejected count is not filtered (most rejected rows
have no valid batch or trainer). The date filter does not apply to Pending (pending = never submitted).
A batch's response rate is the average of its module response rates.

## Testing and review (Stage 7)

- All six SQL files run cleanly, in order, on an empty database.
- Access audit of every table, view and function: RLS on all 17 tables; the public can read
  nothing; staff can read everything the website uses; staff can only write `action_items`.
- Every website query replayed as staff (real numbers), logged-in non-staff (0 rows) and
  public (denied).
- The secret key and the tagging token are used only in server code.
- The public endpoints (email lookup, submit) are rate-limited per device to slow down email guessing.
- Re-running the import with learners added outside the workbook is reported as
  "+N added outside the workbook" instead of a failure.

## Add-on: connect your LMS / enrolment system

Two endpoints, one private token (`ENROLMENT_SYNC_TOKEN`). Send the **programme first** (so new
batches exist), then the **learners**.

### 1. Learner sync API

New enrolments can flow into the portal automatically, so nobody edits Excel or Supabase by hand.

**Endpoint:** `POST https://<site>/api/integrations/learners`
**Header:** `Authorization: Bearer <ENROLMENT_SYNC_TOKEN>` (a private token kept in Vercel and the enrolment system)

```json
{ "learners": [
  { "learner_id": "L1301", "name": "Anitha D", "email": "anitha.d@example.com",
    "phone": "9000001301", "batch_code": "DS-NOV26" }
] }
```

**Reply** (one result per row, in order):

```json
{ "summary": { "received": 3, "created": 1, "updated": 1, "rejected": 1 },
  "results": [ { "row": 1, "learner_id": "L1301", "status": "created" },
               { "row": 2, "learner_id": "L1001", "status": "updated" },
               { "row": 3, "learner_id": "L1302", "status": "rejected",
                 "reason": "Unknown batch DS-JAN27: send its programme to /api/integrations/programme first" } ] }
```

- **Same cleaning rules as the import:** emails are trimmed and lowercased; all five fields are required; phone and ID formats are checked.
- **Rejected with a reason:** unknown batch (send its programme first),
  an email that already belongs to another learner, the same new email for two learners in one
  call, or an earlier duplicate of a learner_id in the same call (the later row is used).
- **Safe to retry:** sending a learner again updates them. Up to 500 learners per call.
- **Least privilege:** it can only add or update learners. It cannot read feedback, cannot delete,
  and returns no personal data. A `GET` with the token is a connection test.
- **Logged:** each call writes counts and reasons (no personal data) to `sync_log`; `/status` shows the last sync.

**Power Automate / Zapier:** use an HTTP action with method `POST`, the URL above, headers
`Authorization: Bearer <token>` and `Content-Type: application/json`, and a body built from the
new enrolment record in the shape above.

**Try it:** `python scripts\test_learner_sync.py https://<site>.vercel.app` (needs
`ENROLMENT_SYNC_TOKEN` in `.env.local`).

### 2. Programme sync API (modules, trainers, order, dates)

When the programme changes in the LMS (a module added or dropped, a new trainer, a new order or
schedule), the LMS sends the batch's **complete** module plan and the portal matches it.

**Endpoint:** `POST https://<site>/api/integrations/programme` (same `Authorization: Bearer <token>` header)

```json
{ "batches": [
  { "batch_code": "DS-JAN27", "course": "Data Science", "start_date": "2027-01-11",
    "modules": [
      { "module": "Python Basics",    "trainer": "Ananya Rao",  "position": 1, "starts_on": "2027-01-11", "ends_on": "2027-01-24" },
      { "module": "Machine Learning", "trainer": "Sameer Khan", "position": 2, "starts_on": "2027-01-25" }
    ] }
] }
```

**Reply** (one result per batch, with what changed):

```json
{ "summary": { "received": 1, "created": 0, "updated": 1, "unchanged": 0, "rejected": 0 },
  "results": [ { "row": 1, "batch_code": "DS-NOV26", "status": "updated", "changes": [
    "Machine Learning: trainer Sameer Khan → Vikram Iyer (earlier feedback stays with Sameer Khan)",
    "Statistics: hidden from the form (kept for its 19 responses)" ] } ] }
```

| LMS change | What the portal does |
|---|---|
| New batch | Created (then its learners can be synced) |
| New module in a batch | Added; a brand-new module name also becomes a module |
| Module spelled differently (`machine-learning`) | Matched to the existing module, same rule as the Excel cleaning |
| Trainer changed | New feedback goes to the new trainer; **old feedback stays with the trainer who taught it** (the trainer is saved on every response) |
| Order / dates changed | The form lists modules in programme order and only shows modules that have started; "Rate … next" on the thank-you page follows that order |
| Module dropped, no feedback yet | Removed |
| Module dropped, has feedback or an action note | Hidden from the form; history and dashboards keep it |
| Course of an existing batch changed | Rejected (would mix two courses' results) |

- `position`, `starts_on`, `ends_on` are optional. Without dates a module is open right away (as today).
- Modules that have not started are left out of response rates, so they are not flagged "Low Response".
- **All or nothing per batch:** one bad module row rejects that batch, because the list is the full
  plan and a partial list would hide modules by mistake. Each batch is applied in one database transaction.
- Least privilege: the database function behind it can only be run by the server, not by staff
  logins or the public. Calls are logged in `sync_log` (changes and reasons only, no learner data)
  and the last one shows on `/status`.
- Once the LMS sync is live, treat the Excel import as the one-time starting point: re-running it
  would reset trainers to the workbook's values.

**Try it:** `python scripts\test_programme_sync.py https://<site>.vercel.app`
