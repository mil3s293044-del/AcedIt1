-- Can one student ever see or change another's history? Run on a throwaway local Postgres, from the repo root:
--   psql -f v2/test/history.sql
-- It makes a pretend sign-in, so never run it on the real project.
\set ON_ERROR_STOP 0
create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
\i v2/db/0002_history.sql
insert into auth.users values ('aaaaaaaa-0000-4000-8000-000000000001'),('bbbbbbbb-0000-4000-8000-000000000002');
set role authenticated; set request.jwt.claim.sub='aaaaaaaa-0000-4000-8000-000000000001';
\echo A saves two, one bad kind, one old day, one junk id
select * from add_history(jsonb_build_array(
 jsonb_build_object('id','11111111-0000-4000-8000-000000000001','day',current_date,'kind','session','data','{"x":1}'::jsonb,'student','bbbbbbbb-0000-4000-8000-000000000002'),
 jsonb_build_object('id','11111111-0000-4000-8000-000000000002','day',current_date+1,'kind','lit','data','{}'::jsonb),
 jsonb_build_object('id','11111111-0000-4000-8000-000000000003','day',current_date,'kind','hack','data','{}'::jsonb),
 jsonb_build_object('id','11111111-0000-4000-8000-000000000004','day','2001-01-01','kind','lit','data','{}'::jsonb),
 jsonb_build_object('id','11111111-0000-4000-8000-000000000005','day',current_date,'kind','lit','data',jsonb_build_object('x',(select string_agg(md5(g::text),'') from generate_series(1,2000) g))),
 jsonb_build_object('id','11111111-0000-4000-8000-000000000006','day',current_date,'kind','lit'),
 jsonb_build_object('id','zzz'), '3'::jsonb));
\echo again: still one copy
select * from add_history(jsonb_build_array(jsonb_build_object('id','11111111-0000-4000-8000-000000000001','day',current_date,'kind','session','data','{"x":9}'::jsonb)));
select count(*) a_sees, min(data->>'x') x from study_history;
\echo must all fail: insert, update, delete
insert into study_history(id,student,day,kind,data) values (gen_random_uuid(),auth.uid(),current_date,'lit','{}');
update study_history set data='{}'; delete from study_history;
\echo B sees none and cannot claim one of A's
set request.jwt.claim.sub='bbbbbbbb-0000-4000-8000-000000000002'; select count(*) b_sees from study_history;
select * from add_history(jsonb_build_array(jsonb_build_object('id','11111111-0000-4000-8000-000000000001','day',current_date,'kind','session','data','{"x":9}'::jsonb)));
\echo signed out must fail twice
set role anon; set request.jwt.claim.sub=''; select count(*) from study_history; select * from add_history('[]');
reset role; select student, count(*) from study_history group by 1;
