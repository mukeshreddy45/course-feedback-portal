-- =====================================================================
-- 004_comment_themes.sql  ·  Themes for learner comments (Stage 4)
-- Run after 003_views.sql.
--
-- How tagging works (done by the Edge Function "tag-comments"):
--   * every theme has a description + example sentences (theme_examples)
--   * Supabase's built-in gte-small model turns each example and each comment
--     into a "meaning vector"; the theme whose examples are closest in meaning wins
--   * a second theme is added when it scores almost as high as the first
--   * if nothing is close enough, the comment is tagged "Other" (no guessing)
-- The original comments are never changed: themes are stored beside them.
-- =====================================================================

-- The checklist of themes, one list per comment box.
create table themes (
  theme_code  text primary key,
  field       text not null check (field in ('liked', 'improve')),
  label       text not null,
  description text not null,
  is_other    boolean not null default false,
  sort_order  smallint not null default 0
);

-- Example sentences per theme. embedding is filled in by the Edge Function.
create table theme_examples (
  theme_code  text not null references themes (theme_code) on delete cascade,
  example     text not null,
  embedding   jsonb,                    -- 384 numbers from gte-small
  primary key (theme_code, example)
);

-- Tuning knobs, changeable with one UPDATE (no redeploy needed).
create table theme_settings (
  id             boolean primary key default true check (id),
  min_score      real not null default 0.80,  -- below this: "Other"
  second_margin  real not null default 0.03   -- 2nd theme kept if within this of the 1st
);
insert into theme_settings default values;

-- The result: up to 2 themes per comment, with the match score.
create table comment_themes (
  response_id  bigint not null references feedback_responses (response_id) on delete cascade,
  field        text not null check (field in ('liked', 'improve')),
  rank         smallint not null check (rank in (1, 2)),
  theme_code   text not null references themes (theme_code),
  score        real not null check (score between -1 and 1),
  tagged_at    timestamptz not null default now(),
  primary key (response_id, field, rank),
  unique (response_id, field, theme_code)
);
create index comment_themes_theme_idx on comment_themes (theme_code);

-- ---------------------------------------------------------------------
-- The checklist
-- ---------------------------------------------------------------------
insert into themes (theme_code, field, label, description, sort_order) values
  ('pace',           'improve', 'Pace',           'The session moves too fast or too slow; the speed of teaching should change.', 1),
  ('practice',       'improve', 'Practice',       'Learners want more hands-on practice, exercises, assignments or their solutions; too much theory.', 2),
  ('audio_tech',     'improve', 'Audio / Tech',   'Problems with sound, microphone, internet, video or screen sharing during the class.', 3),
  ('recordings',     'improve', 'Recordings',     'Class recordings are shared late, missing or of poor quality.', 4),
  ('punctuality',    'improve', 'Punctuality',    'Sessions start late or run over the scheduled time.', 5),
  ('doubt_handling', 'improve', 'Doubt handling', 'Questions and doubts are not taken or not answered by the trainer.', 6),
  ('content',        'improve', 'Content',        'Course material is outdated, irrelevant, too basic or too advanced.', 7),
  ('explanation',    'improve', 'Explanation',    'Concepts are hard to follow or unclear; explanations need to be simpler.', 8),
  ('language',       'improve', 'Language',       'The language of teaching is a problem: English, Hindi, Telugu or Tamil mix, accent or vocabulary.', 9),
  ('clear_explanations', 'liked', 'Clear explanations', 'Concepts were explained clearly and simply, with good examples.', 1),
  ('interactive',        'liked', 'Interactive',        'The session was interactive, with discussion and participation.', 2),
  ('hands_on',           'liked', 'Hands-on practice',  'Practical exercises and hands-on tasks were useful.', 3),
  ('live_coding',        'liked', 'Live coding',        'The trainer coded live and learners followed along.', 4),
  ('real_world',         'liked', 'Real-world examples','Real-world case studies and industry examples made topics relevant.', 5),
  ('quizzes',            'liked', 'Quizzes',            'Quizzes and quick tests helped check understanding.', 6),
  ('materials',          'liked', 'Notes & slides',     'Notes, slides and study material were well organised and useful.', 7),
  ('doubt_solving',      'liked', 'Doubt solving',      'The trainer answered questions and cleared doubts patiently.', 8);

insert into themes (theme_code, field, label, description, is_other, sort_order) values
  ('improve_other', 'improve', 'Other', 'Does not clearly match any improvement theme.', true, 99),
  ('liked_other',   'liked',   'Other', 'Does not clearly match any strength theme.',    true, 99);

-- Each theme's description is also one of its examples.
insert into theme_examples (theme_code, example)
select theme_code, description from themes where not is_other;

insert into theme_examples (theme_code, example) values
  ('pace', 'Session was too fast'), ('pace', 'Too rushed, could not keep up'),
  ('pace', 'Please slow down a little'), ('pace', 'The class was too slow and dragged on'),
  ('practice', 'More practice problems please'), ('practice', 'Too much theory, less practice'),
  ('practice', 'Share assignment solutions'), ('practice', 'Give us more exercises to try ourselves'),
  ('audio_tech', 'Audio was not clear'), ('audio_tech', 'Could not hear the trainer properly'),
  ('audio_tech', 'The screen was not visible'), ('audio_tech', 'Internet kept disconnecting'),
  ('recordings', 'Need recordings shared earlier'), ('recordings', 'The recording was not uploaded'),
  ('recordings', 'Please share the session videos'),
  ('punctuality', 'Start on time'), ('punctuality', 'The class started 15 minutes late'),
  ('punctuality', 'The session ran over the schedule'),
  ('doubt_handling', 'Trainer did not take questions'), ('doubt_handling', 'My doubts were not cleared'),
  ('doubt_handling', 'There was no time for questions'),
  ('content', 'Content felt outdated'), ('content', 'The topics were too basic'),
  ('content', 'The syllabus is not relevant for jobs'),
  ('explanation', 'Could not follow the session at all'), ('explanation', 'The explanations were confusing'),
  ('explanation', 'Explain concepts more simply'),
  ('language', 'Please teach in English only'), ('language', 'The trainer''s accent was hard to follow'),
  ('language', 'Too much Hindi in the class'),
  ('clear_explanations', 'Clear explanations with examples'), ('clear_explanations', 'Concepts were explained simply'),
  ('interactive', 'Interactive session'), ('interactive', 'Lots of discussion and participation'),
  ('hands_on', 'Hands-on exercises were useful'), ('hands_on', 'The practice tasks helped'),
  ('live_coding', 'Live coding helped a lot'), ('live_coding', 'Coding along with the trainer'),
  ('real_world', 'Good real-world case studies'), ('real_world', 'Industry examples were helpful'),
  ('quizzes', 'Liked the quiz at the end'), ('quizzes', 'Quick tests to check understanding'),
  ('materials', 'Notes and slides were well organised'), ('materials', 'Good study material'),
  ('doubt_solving', 'Trainer answered all doubts'), ('doubt_solving', 'Questions were answered patiently');

-- ---------------------------------------------------------------------
-- Review view: every distinct comment with its theme(s) and score
-- ---------------------------------------------------------------------
create view comment_theme_review
with (security_invoker = true) as
select
  ct.field,
  case ct.field when 'liked' then fr.liked else fr.improve end as comment,
  string_agg(t.label || ' (' || to_char(ct.score, 'FM0.00') || ')', ' + ' order by ct.rank) as themes,
  count(distinct ct.response_id) as responses
from comment_themes ct
join feedback_responses fr on fr.response_id = ct.response_id
join themes t on t.theme_code = ct.theme_code
group by ct.field, ct.response_id, comment
order by 1, 2;

-- Simpler aggregate version for reviewing: one line per distinct comment text.
create view comment_theme_summary
with (security_invoker = true) as
select field, comment, themes, count(*) as responses
from comment_theme_review
group by field, comment, themes
order by field, responses desc;

-- ---------------------------------------------------------------------
-- Access: same rules as everything else
-- ---------------------------------------------------------------------
alter table themes          enable row level security;
alter table theme_examples  enable row level security;
alter table theme_settings  enable row level security;
alter table comment_themes  enable row level security;

revoke all on themes, theme_examples, theme_settings, comment_themes from anon, authenticated;
revoke all on comment_theme_review, comment_theme_summary from anon, authenticated;
grant all    on themes, theme_examples, theme_settings, comment_themes to service_role;
grant select on themes, theme_settings, comment_themes to authenticated;
grant select on comment_theme_review, comment_theme_summary to authenticated, service_role;

create policy staff_read on themes         for select to authenticated using (is_staff());
create policy staff_read on theme_settings for select to authenticated using (is_staff());
create policy staff_read on comment_themes for select to authenticated using (is_staff());

-- ---------------------------------------------------------------------
-- Include the new tables in the /status row counts
-- ---------------------------------------------------------------------
create or replace view table_counts
with (security_invoker = true) as
select 'batches'            as table_name, count(*) as row_count from batches
union all select 'learners',            count(*) from learners
union all select 'trainers',            count(*) from trainers
union all select 'modules',             count(*) from modules
union all select 'module_aliases',      count(*) from module_aliases
union all select 'batch_modules',       count(*) from batch_modules
union all select 'raw_feedback',        count(*) from raw_feedback
union all select 'feedback_responses',  count(*) from feedback_responses
union all select 'rejected_responses',  count(*) from rejected_responses
union all select 'action_items',        count(*) from action_items
union all select 'action_item_history', count(*) from action_item_history
union all select 'data_quality_log',    count(*) from data_quality_log
union all select 'staff',               count(*) from staff
union all select 'themes',              count(*) from themes
union all select 'theme_examples',      count(*) from theme_examples
union all select 'comment_themes',      count(*) from comment_themes;
