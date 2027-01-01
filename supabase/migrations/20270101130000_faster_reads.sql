-- قراية أسرع من غير أي تغيير في مين بيشوف إيه.
-- السياسات كانت بتنادي دالة الصلاحية مع كل صف. دلوقتي الصلاحية بتتحسب مرة واحدة في الاستعلام:
--   app_can(tenant_id, 'crm', 'view')  ->  tenant_id in (select app_can_ids('crm', 'view'))
-- التعديل على سياسات القراية (SELECT) والسياسات المقيِّدة (ALL)، وشرط القراية بس. شروط الكتابة (WITH CHECK) زي ما هي.
begin;

-- نفس شروط app_can و app_is_member بالظبط، بس بترجّع كل المعارض المسموحة لصاحب الجلسة مرة واحدة
create or replace function public.app_can_ids(module text, action text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.tenant_id from memberships m where m.user_id = auth.uid() and app_can(m.tenant_id, module, action);
$$;
create or replace function public.app_member_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.tenant_id from memberships m where m.user_id = auth.uid() and app_is_member(m.tenant_id);
$$;
revoke all on function public.app_can_ids(text, text), public.app_member_ids() from public, anon;
grant execute on function public.app_can_ids(text, text), public.app_member_ids() to authenticated, service_role;

do $$
declare p record; q text; c text;
begin
  for p in select tablename, policyname, cmd, qual, with_check from pg_policies
            where schemaname = 'public' and cmd in ('SELECT', 'ALL') and qual is not null loop
    q := p.qual;
    q := replace(q, 'app_sees_lead(tenant_id, assigned_to, created_by)',
      '(app_can(tenant_id, ''crm''::text, ''all''::text) OR (assigned_to = auth.uid()) OR (created_by = auth.uid()))');
    q := regexp_replace(q, 'app_can\(tenant_id, (''[a-z_]+'')::text, (''[a-z_]+'')::text\)', '(tenant_id IN (SELECT public.app_can_ids(\1, \2)))', 'g');
    q := replace(q, 'app_is_member(tenant_id)', '(tenant_id IN (SELECT public.app_member_ids()))');
    q := regexp_replace(q, '(?<!SELECT )(auth\.uid|mfa_ok|app_is_platform_admin)\(\)', '(SELECT \1())', 'g');
    continue when q = p.qual;
    -- سياسة ALL من غير WITH CHECK بتستخدم USING للكتابة: نثبّت الشرط القديم للكتابة زي ما هو
    c := case when p.cmd = 'ALL' and p.with_check is null then format(' with check (%s)', p.qual) else '' end;
    execute format('alter policy %I on public.%I using (%s)%s', p.policyname, p.tablename, q, c);
  end loop;
end $$;

-- فهارس على قد الاستعلامات المستخدمة في الصفحات
create index if not exists journal_lines_account_idx on public.journal_lines (tenant_id, account_id);
create index if not exists journal_entries_date_idx on public.journal_entries (tenant_id, entry_date desc, entry_no desc);
create index if not exists car_expenses_car_idx on public.car_expenses (tenant_id, car_id);
create index if not exists car_purchases_car_idx on public.car_purchases (tenant_id, car_id);
create index if not exists car_status_history_car_idx on public.car_status_history (tenant_id, car_id);
create index if not exists installments_plan_idx on public.installments (tenant_id, plan_id);

notify pgrst, 'reload schema';
commit;
