-- NOT APPLIED ANYWHERE. This is the plan for when v2 has accounts; until then work is saved in the browser.
-- It mirrors src/core/model.js. Lights, counts and "due" are worked out from visits and never stored.
-- Every row carries its student, and every link includes the student, so one student's work can never hang off another's.

create table v2_students (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (length(name) <= 40),
  nights smallint[] check (nights <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(nights) > 0), -- 0 = Sunday, null = any night
  mins smallint not null default 25 check (mins between 5 and 120),
  draft jsonb check (pg_column_size(draft) < 200000), -- a session left half way
  created_at timestamptz not null default now()
);
create table v2_subjects (
  id uuid primary key default gen_random_uuid(),
  student uuid not null default auth.uid() references v2_students on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  spot smallint not null check (spot between 0 and 6), -- which part of the brain it lives in; it never shifts
  created_at timestamptz not null default now(),
  unique (id, student)
);
create unique index v2_subjects_once on v2_subjects (student, lower(name));
create table v2_sacs (
  id uuid primary key default gen_random_uuid(),
  student uuid not null default auth.uid(),
  subject_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 80),
  unit smallint check (unit between 1 and 4), -- null = not known yet
  date date, -- null = not sure yet
  created_at timestamptz not null default now(),
  foreign key (subject_id, student) references v2_subjects (id, student) on delete cascade,
  unique (id, subject_id, student)
);
create table v2_topics (
  id uuid primary key default gen_random_uuid(),
  student uuid not null default auth.uid(),
  subject_id uuid not null,
  sac_id uuid, -- null = straight in the subject
  name text not null check (length(trim(name)) between 1 and 200),
  unit smallint check (unit between 1 and 4), -- only counts while there is no SAC
  type text not null default 'ideas',
  created_at timestamptz not null default now(),
  foreign key (subject_id, student) references v2_subjects (id, student) on delete cascade,
  foreign key (sac_id, subject_id, student) references v2_sacs (id, subject_id, student) on delete set null (sac_id), -- topics outlive their SAC
  unique (id, student)
);
create table v2_ideas (
  id uuid primary key default gen_random_uuid(),
  student uuid not null default auth.uid(),
  topic_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 400),
  back text not null default '' check (length(back) <= 5000), -- the student's own words
  -- a ready-made idea can also bring its own questions (src/core/asks.js); a typed-in one leaves these empty
  ask text check (length(ask) <= 400),
  why jsonb,                    -- "a question" or { q, points }
  points text[],                -- what a full answer says, ticked when marking
  eg text check (length(eg) <= 1000),
  fresh jsonb check (jsonb_typeof(fresh) = 'array'), -- questions not seen yet, two or more so a missed one is asked differently
  created_at timestamptz not null default now(),
  foreign key (topic_id, student) references v2_topics (id, student) on delete cascade
);
create table v2_visits (
  id uuid primary key, -- made when the session ends, so sending it twice saves it once
  student uuid not null,
  topic_id uuid not null,
  sac_id uuid,
  mode text not null,
  how text check (how in ('learn', 'memorise', 'revise', 'test')), -- the way in the student took
  early boolean not null default false, -- gone over before it was due: a right answer here changes no dates
  tool text, -- what they studied with, such as 'Question cards'
  stopped boolean not null default false, -- left half way
  swap jsonb not null default '[]' check (jsonb_typeof(swap) = 'array'), -- idea ids asked a new way, so not a plain question card
  day date not null, -- the student's own day, not the server's
  mins smallint not null check (mins between 1 and 60),
  results jsonb not null check (jsonb_typeof(results) = 'object'), -- { idea id: 0 not yet, 1 with help, 2 recalled }
  created_at timestamptz not null default now(),
  foreign key (topic_id, student) references v2_topics (id, student) on delete cascade
);
create index on v2_sacs (subject_id, student);
create index on v2_topics (subject_id, student);
create index on v2_topics (sac_id);
create index on v2_ideas (topic_id, student);
create index on v2_visits (topic_id, student);
create index on v2_visits (student, day);
create index on v2_sacs (student);
create index on v2_topics (student);
create index on v2_ideas (student);

-- a student sees and changes only their own rows
do $$ declare t text; begin
  foreach t in array array['v2_students','v2_subjects','v2_sacs','v2_topics','v2_ideas','v2_visits'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
  end loop;
  foreach t in array array['v2_subjects','v2_sacs','v2_topics','v2_ideas'] loop
    execute format('grant insert, update, delete on %I to authenticated', t);
    execute format('create policy own on %I for all to authenticated using (student = (select auth.uid())) with check (student = (select auth.uid()))', t);
  end loop;
end $$;
grant insert, update on v2_students to authenticated;
create policy own on v2_students for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- light is earned: visits are read by the student and written only by the server, after a session
create policy own on v2_visits for select to authenticated using (student = (select auth.uid()));
