-- 0045 — a student cannot write their own XP, credits, Premium or board row.
--
-- WHAT WAS WRONG. RLS on `user_profiles` and `leaderboards` asked WHOSE row it
-- was and never WHICH columns, so a signed-in student could open the browser
-- console and set `subscription_tier` to premium, hand themselves a million XP,
-- refill their credits, zero the AI spend that limits them, or put any score on
-- the public board. `code_premium_until` was the one column guarded (0041).
--
-- WHAT REPLACES IT. The rows stay writable, because names, goals, onboarding and
-- settings are genuinely the student's. The columns are an ALLOWLIST: a write
-- carrying a student's JWT keeps the old value of everything not on it, so a
-- column added later is protected until somebody decides otherwise. The write
-- still SUCCEEDS, so a page that sends a protected column alongside its own
-- settings does not lose the settings.
--
-- The server (service role), the signup and code triggers, and the SQL editor
-- all pass through untouched.
--
-- APPLY IT AFTER THE DEPLOY THAT USES IT, not before. Until then the live page
-- records quiz hours and ends a lapsed subscription from the browser, and both
-- would quietly stop. After it, nothing the app does is refused here.
-- Safe to run twice.

-- Is this write coming from a student's own browser?
create or replace function public.is_browser_write()
returns boolean language sql stable set search_path = public as $$
    select coalesce(
        nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', ''
    ) in ('authenticated', 'anon');
$$;

-- ── user_profiles ────────────────────────────────────────────────────────────
create or replace function public.guard_user_profile()
returns trigger language plpgsql set search_path = public as $$
declare
    -- What a student may write about themselves. Everything else is the server's.
    own_columns constant text[] := array[
        'full_name', 'username',
        'onboarding_completed', 'onboarding_completed_at', 'onboarding_tasks',
        'goal_atar', 'goal_course_name', 'goal_university',
        'school_code', 'school_name',
        'ai_model_preference',
        'is_anonymous_on_leaderboard', 'league_anonymous_default',
        'extra'
    ];
    -- `extra` holds both kinds. These keys are the server's: what was bought,
    -- won, converted or awarded. The rest (birthday, daily intent, tour state)
    -- is the student's. accountLock.test.mjs reads this list.
    server_keys constant text[] := array[
        'cred_owned', 'cred_equipped', 'cred_held', 'cred_chips_week',
        'xp_converted', 'xp_converted_week', 'xp_boost_mult', 'xp_boost_expires_at',
        'league_award', 'season_award', 'callout_record', 'atar_history',
        'friend_code'
    ];
    kept   jsonb := '{}'::jsonb;
    sent   jsonb;
    fresh  jsonb;
    col    record;
begin
    if not public.is_browser_write() then
        return new;
    end if;

    sent := (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
               from jsonb_each(to_jsonb(new)) where key = any(own_columns));

    if tg_op = 'UPDATE' then
        fresh := to_jsonb(old);
        kept  := (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
                    from jsonb_each(case when jsonb_typeof(old.extra) = 'object' then old.extra else '{}'::jsonb end)
                   where key = any(server_keys));
    else
        -- A new row starts from the table's own defaults, whatever was sent.
        fresh := '{}'::jsonb;
        for col in
            select a.attname, pg_get_expr(d.adbin, d.adrelid) as expr
              from pg_attribute a
              join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
             where a.attrelid = tg_relid and a.attnum > 0 and not a.attisdropped
        loop
            execute format('select $1 || jsonb_build_object($2, (%s))', col.expr)
               into fresh using fresh, col.attname;
        end loop;
        -- Whose row it is. RLS has already required this to be the caller.
        fresh := fresh || jsonb_build_object('created_by', new.created_by, 'user_id', auth.uid());
    end if;

    sent := jsonb_set(sent, '{extra}',
        ((case when jsonb_typeof(new.extra) = 'object' then new.extra else '{}'::jsonb end) - server_keys) || kept);

    new := jsonb_populate_record(null::public.user_profiles, fresh || sent);
    return new;
end;
$$;

-- BEFORE triggers run in name order: this one first, then 0041's guard, then
-- the updated_date touch.
drop trigger if exists user_profiles_guard_account on public.user_profiles;
create trigger user_profiles_guard_account
    before insert or update on public.user_profiles
    for each row execute function public.guard_user_profile();

-- ── leaderboards ─────────────────────────────────────────────────────────────
-- The server makes the row and every figure on it. A student may change how they
-- appear, and may delete the row when they delete their account.
drop policy if exists "leaderboards_insert_own" on public.leaderboards;

create or replace function public.guard_leaderboard_row()
returns trigger language plpgsql set search_path = public as $$
declare
    asked public.leaderboards := new;
begin
    if not public.is_browser_write() then
        return new;
    end if;
    new := old;
    new.is_anonymous := asked.is_anonymous;
    new.user_name    := asked.user_name;
    new.username     := asked.username;
    return new;
end;
$$;

drop trigger if exists leaderboards_guard_figures on public.leaderboards;
create trigger leaderboards_guard_figures
    before update on public.leaderboards
    for each row execute function public.guard_leaderboard_row();

-- ── xp_events and league_memberships ─────────────────────────────────────────
-- The XP log is what lost XP is rebuilt from at every boot, so a row a student
-- could insert was XP they could give themselves. `weekly_xp` and
-- `final_position` were theirs to edit the same way. Nothing in the app writes
-- either table from the browser.
drop policy if exists "xp_events_insert_own"          on public.xp_events;
drop policy if exists "league_memberships_update_own" on public.league_memberships;
