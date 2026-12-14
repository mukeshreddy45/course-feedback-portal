-- =====================================================================
-- 001_schema.sql  ·  Course Feedback System Portal
-- Tables, keys, constraints and indexes.
-- Run once in Supabase: Dashboard -> SQL Editor -> paste -> Run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Reference data (loaded from the Excel workbook)
-- ---------------------------------------------------------------------

-- One row per batch. Course is stored here, so every batch has exactly one course.
create table batches (
  batch_code  text primary key,                 -- e.g. 'DS-OCT26'
  course      text not null,                    -- e.g. 'Data Science'
  start_date  date not null
);

-- Registered learners. Emails are stored already cleaned (trimmed, lowercase),
-- and the CHECK makes sure nothing un-cleaned can ever be saved.
create table learners (
  learner_id  text primary key,                 -- e.g. 'L1001'
  name        text not null,
  email       text not null unique
              check (email = lower(btrim(email)) and email like '%_@_%._%'),
  phone       text not null,                    -- text, so formats/leading zeros are kept
  batch_code  text not null references batches (batch_code),
  unique (learner_id, batch_code)               -- needed by the composite key in feedback_responses
);
create index learners_batch_idx on learners (batch_code);

-- One list of trainers, used by the Trainer Profile page.
create table trainers (
  trainer_id  smallint generated always as identity primary key,
  name        text not null unique
);

-- One list of modules, used by the Module-across-batches page.
create table modules (
  module_id   smallint generated always as identity primary key,
  name        text not null unique
);

-- Documented correction mapping for misspelled module names.
-- alias_key is the name lowercased with spaces/symbols removed,
-- e.g. 'DeepLearning', 'deep learning' and 'Deep-Learning' all become 'deeplearning'.
-- Every real module also has a row for its own key.
create table module_aliases (
  alias_key   text primary key check (alias_key ~ '^[a-z0-9]+$'),
  module_id   smallint not null references modules (module_id),
  note        text                              -- why this alias exists
);

-- Which module each batch studies, and who teaches it there.
-- The same module can have a different trainer in a different batch.
create table batch_modules (
  batch_module_id smallint generated always as identity primary key,
  batch_code      text not null references batches (batch_code),
  module_id       smallint not null references modules (module_id),
  trainer_id      smallint not null references trainers (trainer_id),
  unique (batch_code, module_id),               -- a batch studies a module only once
  unique (batch_code, batch_module_id)          -- needed by the composite key in feedback_responses
);
create index batch_modules_trainer_idx on batch_modules (trainer_id);
create index batch_modules_module_idx  on batch_modules (module_id);

-- ---------------------------------------------------------------------
-- 2. Feedback
-- ---------------------------------------------------------------------

-- Every historical row exactly as it was in Excel (all text, nothing changed),
-- plus what the cleaning decided. Gives a full audit trail: 473 in = accepted + rejected + duplicate.
create table raw_feedback (
  raw_id          integer primary key,          -- the Excel row number
  timestamp_raw   text,
  email_raw       text,
  module_raw      text,
  teaching_raw    text,
  content_raw     text,
  pace_raw        text,
  overall_raw     text,
  liked_raw       text,
  improve_raw     text,
  status          text check (status in ('accepted', 'rejected', 'duplicate')),
  status_reason   text,                         -- e.g. 'Older duplicate of row 175'
  imported_at     timestamptz not null default now()
);

-- Clean, validated feedback. The ONLY table the dashboards read.
-- Historical rows come from the cleaning script; new rows come from the portal.
create table feedback_responses (
  response_id      bigint generated always as identity primary key,
  learner_id       text not null,
  batch_code       text not null,
  batch_module_id  smallint not null,
  teaching         smallint not null check (teaching between 1 and 5),
  content          smallint not null check (content  between 1 and 5),
  pace             smallint not null check (pace     between 1 and 5),
  overall          smallint not null check (overall  between 1 and 5),
  liked            text check (char_length(liked)   <= 1000),
  improve          text check (char_length(improve) <= 1000),
  submitted_at     timestamptz not null,
  source           text not null check (source in ('historical', 'portal')),
  raw_id           integer unique references raw_feedback (raw_id),   -- null for portal submissions
  created_at       timestamptz not null default now(),

  -- These two keys share batch_code, so the database itself refuses
  -- a module that is not in the learner's own batch.
  foreign key (learner_id, batch_code)      references learners      (learner_id, batch_code),
  foreign key (batch_code, batch_module_id) references batch_modules (batch_code, batch_module_id),

  -- One response per learner per module. Blocks duplicates even if two tabs submit at once.
  unique (learner_id, batch_module_id),

  -- Historical rows must point to their raw row; portal rows must not.
  check ((source = 'historical') = (raw_id is not null))
);
create index feedback_bm_idx        on feedback_responses (batch_module_id);
create index feedback_submitted_idx on feedback_responses (submitted_at);

-- Rows that could not be fixed, with their ORIGINAL values and every reason.
create table rejected_responses (
  rejected_id     bigint generated always as identity primary key,
  raw_id          integer not null unique references raw_feedback (raw_id),
  timestamp_raw   text,
  email_raw       text,
  module_raw      text,
  teaching_raw    text,
  content_raw     text,
  pace_raw        text,
  overall_raw     text,
  liked_raw       text,
  improve_raw     text,
  reasons         text[] not null check (cardinality(reasons) > 0),
  rejected_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. Needs Attention: action status, notes and history
-- ---------------------------------------------------------------------

-- Current state, one row per batch-module that the team has acted on.
create table action_items (
  batch_module_id  smallint primary key references batch_modules (batch_module_id),
  status           text not null default 'open' check (status in ('open', 'action_taken')),
  note             text check (char_length(note) <= 2000),
  action_taken_at  timestamptz,                 -- used for the "before vs after" ratings
  updated_by       uuid,                        -- Supabase Auth user id of the employee
  updated_at       timestamptz not null default now(),
  check ((status = 'action_taken') = (action_taken_at is not null))
);

-- Every change ever made, written automatically by the trigger below.
create table action_item_history (
  history_id       bigint generated always as identity primary key,
  batch_module_id  smallint not null references batch_modules (batch_module_id),
  status           text not null,
  note             text,
  changed_by       uuid,
  changed_at       timestamptz not null default now()
);
create index action_history_bm_idx on action_item_history (batch_module_id, changed_at desc);

create function log_action_item_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into action_item_history (batch_module_id, status, note, changed_by)
  values (new.batch_module_id, new.status, new.note, new.updated_by);
  return new;
end $$;

create trigger action_items_history
after insert or update on action_items
for each row execute function log_action_item_change();

-- ---------------------------------------------------------------------
-- 4. Data-quality log: one row per cleaning run (feeds the Data Health card)
-- ---------------------------------------------------------------------
create table data_quality_log (
  run_id      bigint generated always as identity primary key,
  run_at      timestamptz not null default now(),
  raw_rows    integer not null,
  accepted    integer not null,
  rejected    integer not null,
  duplicates  integer not null,
  details     jsonb,                            -- counts per issue type
  check (raw_rows = accepted + rejected + duplicates)
);
