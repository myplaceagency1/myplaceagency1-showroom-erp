-- الصلاحيات بتتحسب مرة في الاستعلام، والدوال الجديدة مبترجّعش غير معارض صاحب الجلسة (migration 20270101130000)
create function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
select pg_temp.ok(not exists (select 1 from pg_policies where schemaname = 'public' and cmd in ('SELECT','ALL') and qual ~ '(app_can|app_is_member)\(tenant_id'), 'no read policy checks permissions row by row');
select pg_temp.ok(not has_function_privilege('anon', 'app_can_ids(text,text)', 'execute') and not has_function_privilege('anon', 'app_member_ids()', 'execute'), 'visitors cannot call the new functions');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select pg_temp.ok((select count(*) > 0 from app_member_ids()) and not exists (select 1 from app_member_ids() i where not app_is_member(i)), 'only my showrooms');
select pg_temp.ok((select count(*) = 0 from leads where tenant_id not in (select app_member_ids())), 'no leads from other showrooms');
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, false);
select pg_temp.ok((select count(*) = 0 from app_member_ids()) and (select count(*) = 0 from cars), 'a stranger sees nothing');
reset role;
