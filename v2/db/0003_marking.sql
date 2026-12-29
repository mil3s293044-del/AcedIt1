-- Acedit v2: limits for AI marking, so nobody can run up the bill. Run once, after 0002_history.sql.
-- It counts how many answers were marked. It never holds an answer.
create table marking_use (
  day date not null,
  student uuid not null references auth.users (id) on delete cascade,
  marks integer not null default 0,
  primary key (day, student)
);
create table marking_total (day date primary key, marks integer not null default 0);
alter table marking_use enable row level security;
alter table marking_total enable row level security;
revoke all on marking_use, marking_total from public, anon, authenticated;

-- Take one mark from today's allowance. The two numbers are the whole limit: change them here.
create function take_mark() returns text
language plpgsql security definer set search_path = '' as $$
declare
  each_student constant integer := 60;
  whole_app constant integer := 1000;
  me uuid := auth.uid();
  today date := (now() at time zone 'Australia/Melbourne')::date;
  got integer;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  insert into public.marking_use as u (day, student, marks) values (today, me, 1)
    on conflict (day, student) do update set marks = u.marks + 1 where u.marks < each_student
    returning marks into got;
  if got is null then return 'limit'; end if;
  insert into public.marking_total as t (day, marks) values (today, 1)
    on conflict (day) do update set marks = t.marks + 1 where t.marks < whole_app
    returning marks into got;
  if got is null then return 'busy'; end if;
  return 'ok';
end $$;
revoke all on function take_mark() from public, anon;
grant execute on function take_mark() to authenticated;
