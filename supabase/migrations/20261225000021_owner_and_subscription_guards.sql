-- 21: سد 3 ثغرات اتأكدنا منها بالتجربة:
--   1) صاحب المعرض كان يقدر يفعّل اشتراكه أو يمد التجربة بنفسه من برّه الشاشات (سياسة tenants_update بتسمح بكل الأعمدة).
--   2) المدير العام (users:edit) كان يقدر يخلّي نفسه مالك ويوقف المالك الحقيقي.
--   3) اللي مش مالك كان يقدر يلغي الدخول بخطوتين للمالك، ويعدّل صلاحيات الدور بتاعه هو.
-- auth.uid() فاضي = service role أو تشغيل من قاعدة البيانات نفسها، فمش بنمنعه.

create or replace function public.app_is_owner(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m join roles r on r.id = m.role_id
                  where m.tenant_id = t and m.user_id = auth.uid() and m.status = 'active' and r.key = 'owner');
$$;
revoke execute on function public.app_is_owner(uuid) from public, anon, authenticated;

create or replace function public.app_guard_subscription() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not app_is_platform_admin()
     and (new.subscription_status, new.trial_ends_at, new.plan_id, new.created_at, new.id)
         is distinct from (old.subscription_status, old.trial_ends_at, old.plan_id, old.created_at, old.id) then
    raise exception 'الاشتراك بيتغيّر من إدارة المنصة بس';
  end if;
  return new;
end $$;
drop trigger if exists tenants_guard_subscription on public.tenants;
create trigger tenants_guard_subscription before update on public.tenants for each row execute function public.app_guard_subscription();

create or replace function public.app_guard_owner_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare t uuid := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end; owner_role uuid;
begin
  if tg_op = 'UPDATE' and (new.tenant_id, new.user_id) is distinct from (old.tenant_id, old.user_id) then
    raise exception 'مينفعش تنقل موظف لحساب أو معرض تاني';
  end if;
  if auth.uid() is null or app_is_owner(t)
     or (tg_op = 'INSERT' and not exists (select 1 from memberships where tenant_id = t)) then  -- أول مالك وقت إنشاء المعرض
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select id into owner_role from roles where tenant_id = t and key = 'owner';
  if (tg_op <> 'DELETE' and new.role_id = owner_role) or (tg_op <> 'INSERT' and old.role_id = owner_role) then
    raise exception 'المالك بس اللي يقدر يضيف مالك أو يغيّر بياناته';
  end if;
  if tg_op = 'UPDATE' and old.user_id = auth.uid() and new.role_id is distinct from old.role_id then
    raise exception 'مينفعش تغيّر دورك بنفسك';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists memberships_guard_owner_role on public.memberships;
create trigger memberships_guard_owner_role before insert or update or delete on public.memberships for each row execute function public.app_guard_owner_role();

create or replace function public.app_guard_own_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.permissions is distinct from old.permissions and not app_is_owner(old.tenant_id)
     and exists (select 1 from memberships m where m.role_id = old.id and m.user_id = auth.uid()) then
    raise exception 'مينفعش تغيّر صلاحيات الدور بتاعك بنفسك';
  end if;
  return new;
end $$;
drop trigger if exists roles_guard_own on public.roles;
create trigger roles_guard_own before update on public.roles for each row execute function public.app_guard_own_role();

create or replace function public.reset_member_mfa(p_tenant uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not app_can(p_tenant, 'users', 'edit') then raise exception 'غير مسموح'; end if;
  if p_user = auth.uid() then raise exception 'مينفعش تلغيها لنفسك من هنا، الغيها من صفحة حسابي'; end if;
  if not exists (select 1 from memberships m where m.tenant_id = p_tenant and m.user_id = p_user) then raise exception 'الموظف ده مش في المعرض'; end if;
  if not app_is_owner(p_tenant) and exists (select 1 from memberships m join roles r on r.id = m.role_id
       where m.user_id = p_user and r.key = 'owner') then raise exception 'المالك بس اللي يقدر يعمل كده لمالك'; end if;
  delete from auth.mfa_factors where user_id = p_user;
end $$;

revoke execute on function public.app_guard_subscription(), public.app_guard_owner_role(), public.app_guard_own_role() from public, anon, authenticated;
revoke execute on function public.reset_member_mfa(uuid, uuid), public.tenant_mfa_status(uuid), public.app_sees_lead(uuid, uuid, uuid) from public, anon;
grant execute on function public.reset_member_mfa(uuid, uuid), public.tenant_mfa_status(uuid), public.app_sees_lead(uuid, uuid, uuid) to authenticated;
notify pgrst, 'reload schema';
