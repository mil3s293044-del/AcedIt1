-- Can a student get past the marking limit, or see anyone's count? Run after v2/test/history.sql, on the same throwaway Postgres.
\set ON_ERROR_STOP 0
reset role; \i v2/db/0003_marking.sql
set role authenticated; set request.jwt.claim.sub='aaaaaaaa-0000-4000-8000-000000000001';
\echo 60 ok then 5 limit
select take_mark() r, count(*) from generate_series(1,65) group by 1 order by 2 desc;
\echo B still has theirs
set request.jwt.claim.sub='bbbbbbbb-0000-4000-8000-000000000002'; select take_mark();
\echo must all fail: read, change, signed out, anon
select * from marking_use; update marking_use set marks=0; select * from marking_total;
set request.jwt.claim.sub=''; select take_mark(); set role anon; select take_mark();
\echo the whole app is full: B is told busy
reset role; update marking_total set marks=1000; set role authenticated; set request.jwt.claim.sub='bbbbbbbb-0000-4000-8000-000000000002'; select take_mark(); reset role;
\echo 61
select sum(marks)-1 from marking_use;
