-- Can anyone save without an age, or change one? Run after history.sql and marking.sql, on the same throwaway Postgres.
\set ON_ERROR_STOP 0
reset role; \i v2/db/0004_age.sql
insert into auth.users values ('cccccccc-0000-4000-8000-000000000003'),('dddddddd-0000-4000-8000-000000000004');
set role authenticated; set request.jwt.claim.sub='cccccccc-0000-4000-8000-000000000003';
\echo no age: false, then two refusals
select has_age(); select * from add_history(jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'day',current_date,'kind','lit','data','{}'::jsonb))); select take_mark();
\echo must all fail: 99, null, an old answer, reading, writing
select save_age(99,current_date); select save_age(null,current_date); select save_age(16,'2020-01-01'); select * from student_age; insert into student_age values (auth.uid(),18,current_date);
\echo ok, true, then saves and marks
select save_age(16,current_date); select has_age(); select saved from add_history(jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'day',current_date,'kind','lit','data','{}'::jsonb)));
\echo the first answer stands: ok, and still 16
select save_age(12,current_date), save_age(18,current_date); reset role; select age from student_age;
\echo under 13 with nothing saved: young, and the account is gone (0)
set role authenticated; set request.jwt.claim.sub='dddddddd-0000-4000-8000-000000000004'; select save_age(12,current_date); reset role; select count(*) from auth.users where id='dddddddd-0000-4000-8000-000000000004';
\echo under 13 with work on it: kept (1)
set role authenticated; set request.jwt.claim.sub='aaaaaaaa-0000-4000-8000-000000000001'; select save_age(12,current_date); reset role; select count(*) from auth.users where id='aaaaaaaa-0000-4000-8000-000000000001';
\echo signed out: must all fail
set role anon; set request.jwt.claim.sub=''; select has_age(); select save_age(16,current_date); reset role;
