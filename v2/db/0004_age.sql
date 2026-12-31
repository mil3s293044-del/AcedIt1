-- Acedit v2: no age, no saving. Run once, after 0003_marking.sql, and only once the site with the age question is live.
--
-- An account holds the age the student gave and the day they gave it, never a birthday. 18 means 18 or over.
-- The website asks, but this is what enforces it: without a row here, nothing can be saved or marked, whatever the browser sends.
create table student_age (
  student uuid primary key references auth.users (id) on delete cascade,
  age smallint not null check (age between 13 and 18),
  asked date not null,
  created_at timestamptz not null default now()
);
alter table student_age enable row level security;
revoke all on student_age from public, anon, authenticated;

create function has_age() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.student_age a where a.student = auth.uid());
$$;

-- 'ok': saved, or already on file (the first answer stands). 'young': under 13, and the empty account they just made is gone.
-- 'kept': under 13, but there is work on the account (or this isn't allowed to delete it), so a person should look at it.
create function save_age(age integer, asked date) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if age is null or age < 0 or age > 18 or asked is null or asked not between current_date - 2 and current_date + 1 then
    raise exception 'Not an age' using errcode = '22023';
  end if;
  if exists (select 1 from public.student_age a where a.student = me) then return 'ok'; end if;
  if age < 13 then
    if exists (select 1 from public.study_history h where h.student = me) then return 'kept'; end if;
    begin delete from auth.users u where u.id = me;
    exception when insufficient_privilege then return 'kept'; end;
    return 'young';
  end if;
  insert into public.student_age (student, age, asked) values (me, save_age.age, save_age.asked) on conflict do nothing;
  return 'ok';
end $$;

create function needs_age() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.student_age a where a.student = new.student) then
    raise exception 'An age is needed first' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger needs_age before insert on study_history for each row execute function needs_age();
create trigger needs_age before insert on marking_use for each row execute function needs_age();

revoke all on function has_age(), save_age(integer, date), needs_age() from public, anon, authenticated;
grant execute on function has_age(), save_age(integer, date) to authenticated;
