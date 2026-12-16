# Echo · Course Feedback System Portal

Learners rate each module of their batch; the team sees on live dashboards how every
course, batch, module and trainer is doing. Built for the Techademy take-home assignment.

**Stack:** Next.js (App Router) · React · TypeScript · Tailwind CSS · Supabase (PostgreSQL) ·
Python (pandas, openpyxl) for data cleaning · Recharts · Vercel. Free plans only.

## For reviewers

| What | Link |
|---|---|
| Live portal (learner feedback form) | https://course-feedback-portal-rho.vercel.app |
| Team dashboards (staff login) | https://course-feedback-portal-rho.vercel.app/dashboard |
| Database view: clean, rejected and duplicate rows | https://course-feedback-portal-rho.vercel.app/data |
| Data health: row counts, last import, access check | https://course-feedback-portal-rho.vercel.app/status |
| Source code | https://github.com/mukeshreddy45/course-feedback-portal |

The team pages need a staff login, which is shared separately (never in this repo).
To try the form, use any registered sample email from the workbook; an unknown email
shows "This email is not registered."

**Checked on the live site (16 Dec 2026):** feedback saves and locks the module, new comments
get AI themes within seconds, the dashboards update live without a refresh, the form
works on a phone, staff-only pages refuse anyone not on the staff list, and the data
reconciles exactly: 473 workbook rows = 449 clean + 15 rejected + 9 duplicates.

**Next (planned add-on, not merged):** an LMS / enrolment integration, so new learners and
programme changes (modules, trainers, order, dates) flow in automatically through a private
API. It is on the `addon-learner-sync` branch.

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
| 7 | Bug sweep, security and privilege audit, fixes (`006_fixes.sql`) | ✅ |
| 8 | Final checks on the live site, docs, hand-over | ✅ |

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
7. `009_health.sql`: Programme health numbers for the Overview and Batch comparison
   (007 and 008 belong to the LMS add-on on its own branch; 009 does not need them)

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
| `/dashboard` | Responses, average Teaching / Content / Pace / Overall, rejected records, week-by-week average overall |
| `/dashboard/batches` | Averages per batch; response rate per batch-module (unique learners who responded ÷ learners in batch × 100), **Low Response** below 50% |
| `/dashboard/pending` | Choose batch + module → learners who have not responded (name, email, phone, batch, module, status) + copy reminder message |
| `/dashboard/modules` | One module across every batch: trainer, 4 averages, responses, and the gap between batches |
| `/dashboard/trainers` | One trainer: averages, weekly trend, by batch, by module, all comments |
| `/dashboard/attention` | Batch-modules with average overall below 3, with comments and **Action taken** + note (saved, with history) |
| `/data` | Read-only clean responses, rejected records (original values + reasons) and removed duplicates |

**Live updates:** every team page (all six dashboards, `/data` and `/status`) refreshes itself about
2 seconds after new feedback is submitted (Supabase Realtime; a burst of submissions causes one refresh). The **Live** badge at the top
shows the connection; if it drops, the badge says so and a normal refresh shows the latest data.

**Page states:** a loading skeleton while numbers load, empty states when a filter matches nothing,
a friendly error page with **Try again** if the database cannot be reached (technical details go to
the server log only, never to the screen), a "Saved" confirmation
for action notes, and a custom "page not found".

**Filters:** course, batch, trainer and date range on every dashboard, kept in the address bar.
Calculations are SQL functions (`supabase/migrations/005_dashboards.sql`) on the clean data.

**Operations note:** re-running the workbook import replaces historical rows, which also removes their comment themes. Run `python scripts\\run_backfill.py` afterwards to re-tag them. Portal submissions and their themes are untouched.

**Assumptions:** weeks start Monday (IST). The rejected count is not filtered (most rejected rows
have no valid batch or trainer). The date filter does not apply to Pending (pending = never submitted).
A batch's response rate is the average of its module response rates.
The Programme health bands add our own cut-offs on top of the brief's two (overall below 3.0,
response rate below 50%): Critical below 2.5 or below 30%, Good from 3.5 or from 75%, and
fewer than 5 responses counted as Low sample. They are a team aid, not part of the brief, and
can be changed in `lib/dashboard/severity.ts`.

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

### Programme health (beyond the brief)

The Overview has a **Programme health** panel, and Batch comparison has a **Health per batch-module**
table. This is an addition to the assignment: it builds on the brief's two thresholds without
changing them. Every batch-module is sorted into a band for its average overall rating and for its
response rate:

| Band | Overall rating | Response rate |
|---|---|---|
| Critical | below 2.5 | below 30% |
| Needs attention / Low Response | 2.5 – 3.0 | 30 – 50% |
| Watch / OK | 3.0 – 3.5 | 50 – 75% |
| Good | 3.5 and above | 75% and above |

- The brief's own lines stay exact: below 3.0 is what Needs attention lists, and every rate below 50%
  is labelled **Low Response**.
- Fewer than 5 responses is shown as **Low sample** and is never called Critical.
- **Weakest rating** shows which of Teaching, Content, Pace and Overall gets the largest share of 1–2★
  answers (on the sample data: Pace, 13.4%).
- **Most urgent** lists the lowest-rated batch-modules. Clicking any band opens Batch comparison
  filtered to that band.
- Everything follows the course, batch, trainer and date filters. All thresholds live in one file,
  `lib/dashboard/severity.ts`.
- On the sample data: rating 1 Critical, 2 Needs attention, 6 Watch, 15 Good; response rate
  2 Critical, 1 Low, 13 OK, 8 Good (24 batch-modules).

### Test checklist (assignment Phase 6)

| Test | Result |
|---|---|
| Registered and unregistered emails | Registered email shows name, batch and course; `guest123@example.com` shows *"This email is not registered."* (live site) |
| Learners in different batches, correct module lists | Each learner sees only their batch's modules; the server and the database (composite key) both refuse a module from another batch |
| Correct trainer assignments | React shows Neha Kapoor for FS-OCT26 and Rahul Sharma for FS-NOV26, matching Batch_Modules |
| Previously submitted feedback | The module shows **Submitted** and cannot be picked; a forced re-send gets *"You have already submitted feedback for this module."* |
| Duplicate submissions | Blocked by the dropdown, the server and the database's unique rule; the workbook's 9 older copies were removed, latest kept |
| Valid and invalid ratings | Only whole stars 1–5 are accepted (browser, server and database check); the workbook's 2 missing and 2 out-of-range ratings are in Rejected |
| Dashboard calculations | Overview: 449 responses, Teaching 3.74, Content 3.57, Pace 3.39, Overall 3.59, 15 rejected: matches SQL run directly on the clean table |
| Response rates | All three DM-NOV26 modules below 50% (24.1%, 27.6%, 31.0%) and flagged **Low Response** |
| Pending lists | DS-NOV26 · Machine Learning: 12 of 34 learners pending, with phone numbers visible to staff only |
| Trainer comparisons | Sameer Khan: overall 2.72 over 36 responses; React FS-OCT26 2.40 vs FS-NOV26 3.63 on the module page |
| Needs Attention | React FS-OCT26 (2.40), ML Fundamentals AI-NOV26 (2.71), Machine Learning DS-NOV26 (2.73) |
| Action Taken updates | Mark, edit note, reopen and no-note cases saved; every change logged in `action_item_history`; non-staff blocked |
| Rejected record counts | 15 rejected with original values and reasons; 473 = 449 clean + 15 rejected + 9 duplicates |
| Mobile responsiveness | Form and dashboards checked on a phone (live site) |
| Access restrictions | Public sees nothing; logged-in non-staff see nothing; staff can only write action notes (audit above) |
| New submissions reach the dashboards | Live test: Overview went from 449 to 450 within seconds of a phone submission, no refresh (test rows deleted afterwards) |

## Deploy from scratch

Free plans only; no card needed anywhere.

1. **Supabase project:** create a project (region Mumbai, `ap-south-1`). In Data API settings,
   leave "Grant API access to new tables automatically" **unticked** (the SQL files grant exactly
   what is needed). In Authentication, turn **off** "Allow new users to sign up".
2. **Database:** run `supabase/migrations/001` to `006` in order in the SQL Editor (see Database above).
3. **Comment themes:** deploy the `tag-comments` Edge Function and add its `TAG_COMMENTS_TOKEN`
   secret (see Comment themes above).
4. **Import the workbook (Python 3.9+):**
   ```bash
   pip install -r scripts/requirements.txt
   cp .env.example .env.local        # fill in URL, SUPABASE_SECRET_KEY and TAG_COMMENTS_TOKEN
   python scripts/import_workbook.py # cleans, loads and verifies (stops on any mismatch)
   python scripts/run_backfill.py    # tags the historical comments
   ```
5. **Vercel:** Add New → Project → import this GitHub repository (framework: Next.js, no other
   settings). Before the first deploy add the environment variables from `.env.example`:
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as plain values,
   `SUPABASE_SECRET_KEY` and `TAG_COMMENTS_TOKEN` as **Sensitive**, all for Production and Preview.
   Optional: Settings → Functions → region Mumbai (`bom1`), close to the database. Deploy.
6. **Team logins:** create each employee in Supabase → Authentication → Users (Auto Confirm),
   then add them to `staff` (see Team dashboards above).
7. **Check:** open `/status` (row counts, last import, public access blocked), then submit one
   test feedback and watch it appear on `/dashboard`.

Every push to `main` deploys automatically; other branches get a private preview link.

## Add-on: team notifications (groundwork, branch `addon-notifications`)

In-app notifications for the team, built with free tools only (no email, no paid services).
**Ready on this branch:** the database part and the shared code. **Next step:** the bell, panel,
toast, "since your last visit" strip and settings screen.

| Kind | When | Example | Opens |
|---|---|---|---|
| Rating drop | A new response moves a batch-module into Needs attention or Critical | "HTML & CSS · FS-OCT26 dropped to 2.89" | Needs attention |
| Low response | Daily 09:30 IST, at most once a week per batch-module under 50% | "SEO · DM-NOV26 at 27.6% response" | Pending (that module) |
| Action follow-up | 7 days after Action Taken | "Overall 2.40 before → 3.10 since 09 Dec" | Needs attention |
| Recurring theme | Same improvement theme 3+ times on one batch-module in 7 days | "Pace came up 3× for HTML & CSS · FS-OCT26" | Trainer profile |
| Data check | An import or LMS sync rejects rows | "Workbook import: 15 rows rejected" | Data / Status |

**Privacy:** notifications hold only course, batch, module, trainer and numbers. Never a learner's
name, email, phone or comment. Only staff can read them; each person's read marks and settings are
their own. Only the database creates notifications: staff logins cannot create or run them.

**No spam:** a rating drop fires only when a module moves into a worse band (once per band per day);
weekly items once per week; follow-ups once. Workbook (historical) rows never notify.

**Setup (when this add-on is merged):**

1. Supabase SQL Editor: run `supabase/migrations/010_notifications.sql`.
2. Supabase → Database → Extensions: turn on **pg_cron**, then run `011_notifications_schedule.sql`
   (daily job at 09:30 IST). To run it once by hand: `select notify_daily();`
3. Merge the branch. Shared code: `lib/notifications/types.ts` (kinds, labels, safe links) and
   `lib/notifications/data.ts` (list with read flags, mark read, save settings).

**Tested locally:** a 3.125 module needed two 1-star portal responses to cross below 3.0, and notified
exactly once; a third did not repeat; running the daily job twice added nothing new; a fresh import
with the trigger installed still passes all 9 checks and created no rating notifications; staff
see 8, a logged-in non-staff account 0, the public is refused; staff cannot create notifications,
run the job, or mark reads for someone else.
