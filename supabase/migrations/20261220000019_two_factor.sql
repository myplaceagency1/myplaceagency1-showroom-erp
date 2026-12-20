-- الدخول بخطوتين (تطبيق المصادقة على الموبايل، Supabase Auth MFA).
-- الحساب اللي مشغّله مش بيشوف ولا بيكتب أي بيانات قبل ما يكتب الكود (جلسة aal2)،
-- حتى لو حد عرف كلمة السر ونادى الـ API مباشرة. الحسابات اللي مش مشغّلاه زي ما هي.

create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or auth.uid() is null
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.mfa_ok() from public;
grant execute on function public.mfa_ok() to authenticated, anon, service_role;

-- كل صلاحيات المعرض بتعدي من الدالتين دول (السياسات ودوال الترحيل): قبل الكود = مش عضو ومالوش صلاحية
create or replace function app_is_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_ok() and exists (
    select 1 from memberships m
     where m.tenant_id = t and m.user_id = auth.uid() and m.status = 'active'
  );
$$;

create or replace function app_can(t uuid, module text, action text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_ok() and exists (
    select 1
      from memberships m
      join roles r on r.id = m.role_id
     where m.tenant_id = t and m.user_id = auth.uid() and m.status = 'active'
       and (r.key = 'owner' or coalesce(r.permissions -> module, '[]'::jsonb) ? action)
  );
$$;

-- وكمان سياسة مقيِّدة على كل جدول عليه حماية صفوف
do $$
declare t record;
begin
  for t in select c.relname from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity loop
    execute format('drop policy if exists mfa_required on public.%I', t.relname);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t.relname);
  end loop;
end $$;

-- مين في المعرض مشغّلها (لصفحة المستخدمين)
create or replace function public.tenant_mfa_status(p_tenant uuid) returns table(user_id uuid, enabled boolean)
language sql stable security definer set search_path = public, auth as $$
  select m.user_id, exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = 'verified')
    from memberships m
   where m.tenant_id = p_tenant and app_can(p_tenant, 'users', 'view');
$$;
grant execute on function public.tenant_mfa_status(uuid) to authenticated;

-- صاحب الصلاحية على المستخدمين يلغيها لموظف ضيّع موبايله
create or replace function public.reset_member_mfa(p_tenant uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not app_can(p_tenant, 'users', 'edit') then raise exception 'غير مسموح'; end if;
  if p_user = auth.uid() then raise exception 'مينفعش تلغيها لنفسك من هنا، الغيها من صفحة حسابي'; end if;
  if not exists (select 1 from memberships m where m.tenant_id = p_tenant and m.user_id = p_user) then raise exception 'الموظف ده مش في المعرض'; end if;
  delete from auth.mfa_factors where user_id = p_user;
end $$;
grant execute on function public.reset_member_mfa(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
