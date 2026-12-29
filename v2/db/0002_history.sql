-- Acedit v2, first real version: one student's study history, and nothing else.
-- Run this once in the SQL editor of the NEW v2 Supabase project. It does not need 0001_brain.sql, which is a later plan.
--
-- History only ever grows. The app works everything else out from it (what's lit, how the brain has grown, when each
-- idea comes back), so there is no score or streak stored anywhere that could disagree with it.

create table study_history (
  id uuid primary key,                       -- made on the student's device, so sending twice saves once
  student uuid not null references auth.users (id) on delete cascade,
  seq bigint generated always as identity,   -- the order things arrived in
  day date not null,                         -- the student's own date, not the server's
  kind text not null check (kind in ('session', 'lit', 'night', 'date', 'tool', 'flag')),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  created_at timestamptz not null default now()
);
create index study_history_student on study_history (student, seq);

alter table study_history enable row level security;
revoke all on study_history from public, anon, authenticated;
grant select on study_history to authenticated;
create policy own on study_history for select to authenticated using (student = (select auth.uid()));

-- The only way in. Whose history it is comes from who is signed in, never from what was sent.
-- Answers one row for each item: true is saved (now or before), false can never be saved, so the app stops trying.
create function add_history(items jsonb) returns table (item uuid, saved boolean)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  x jsonb; k uuid; d date; today integer;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 50 then
    raise exception 'Send a list of up to 50' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  select count(*) into today from public.study_history h where h.student = me and h.created_at > now() - interval '1 day';
  if today + jsonb_array_length(items) > 3000 then raise exception 'Too many today' using errcode = '54000'; end if;

  for x in select * from jsonb_array_elements(items) loop
    begin
      k := (x ->> 'id')::uuid;
    exception when others then continue;     -- no usable id, so there is nothing to answer about
    end;
    if k is null then continue; end if;
    item := k; saved := false;
    begin
      d := (x ->> 'day')::date;
      if d between current_date - 400 and current_date + 1 then
        insert into public.study_history (id, student, day, kind, data) values (k, me, d, x ->> 'kind', x -> 'data')
        on conflict (id) do nothing;
        saved := exists (select 1 from public.study_history h where h.id = k and h.student = me);
      end if;
    exception when data_exception or integrity_constraint_violation then saved := false;
    end;
    return next;
  end loop;
end $$;
revoke all on function add_history(jsonb) from public, anon;
grant execute on function add_history(jsonb) to authenticated;
