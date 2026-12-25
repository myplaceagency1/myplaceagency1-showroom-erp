-- 22: إدارة المنصة منفصلة عن سيستم المعرض: الاشتراكات والدفعات وبيانات المشتركين، وللأدمن بس.
--   * بيانات المشترك والملاحظات الداخلية في جدول لوحده (tenant_admin) المعرض مش بيشوفه.
--   * كل دفعة بتمد الاشتراك (paid_until)، وآخر دفعة ينفع تتلغي ويرجع التاريخ زي ما كان.
--   * الاشتراك بقى ليه تأثير: الموقوف، والتجربة اللي خلصت، واللي فات على ميعاده أسبوع = قراءة بس، ومفيش بيانات بتتمسح.
--   * حدود الباقة (المستخدمين والفروع) بتتطبق في قاعدة البيانات.

create or replace function public.app_is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_ok() and coalesce((select is_platform_admin from profiles where id = auth.uid()), false);
$$;

alter table public.tenants add column if not exists paid_until date;

create table if not exists public.tenant_admin (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  contact_name text check (length(contact_name) <= 120), contact_phone text check (length(contact_phone) <= 40),
  contact_email text check (length(contact_email) <= 200), city text check (length(city) <= 80),
  notes text check (length(notes) <= 4000), updated_at timestamptz not null default now()
);
create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  plan_id uuid not null references public.plans(id),
  amount numeric(12,2) not null check (amount >= 0),
  months int not null check (months between 1 and 36),
  paid_at date not null default current_date,
  period_from date not null, period_to date not null,
  method text not null default 'cash' check (method in ('cash','bank','instapay','wallet','other')),
  reference text check (length(reference) <= 120), notes text check (length(notes) <= 1000),
  prev_paid_until date, prev_status text, prev_plan_id uuid,
  voided_at timestamptz, created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists subscription_payments_tenant_idx on public.subscription_payments(tenant_id, created_at desc);
alter table public.tenant_admin enable row level security;
alter table public.subscription_payments enable row level security;
revoke all on public.tenant_admin, public.subscription_payments from anon;
revoke insert, update, delete, truncate on public.subscription_payments from authenticated;  -- الكتابة من الدوال بس
drop policy if exists tenant_admin_all on public.tenant_admin;
create policy tenant_admin_all on public.tenant_admin for all to authenticated using (app_is_platform_admin()) with check (app_is_platform_admin());
drop policy if exists subscription_payments_read on public.subscription_payments;
create policy subscription_payments_read on public.subscription_payments for select to authenticated using (app_is_platform_admin());

insert into public.plans(name, max_users, max_branches, monthly_price)
select * from (values ('البداية', 5, 1, 1500::numeric), ('المحترف', 20, 3, 3500), ('المؤسسات', null, null, 7500)) v(n, u, b, p)
where not exists (select 1 from public.plans);

-- الحالة الفعلية: due = فات ميعاد الدفع بس لسه في مهلة الأسبوع، expired = قراءة بس
create or replace function public.app_tenant_state(t uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when subscription_status in ('suspended', 'cancelled') then subscription_status
    when subscription_status = 'trial' then case when trial_ends_at is not null and trial_ends_at < now() then 'trial_ended' else 'trial' end
    when paid_until is not null and paid_until + 7 < current_date then 'expired'
    when subscription_status = 'past_due' or paid_until < current_date then 'due'
    else 'active' end
  from tenants where id = t;
$$;
create or replace function public.app_tenant_open(t uuid) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(app_tenant_state(t) in ('trial', 'active', 'due'), false) $$;

-- كل كتابة في المعرض بتعدّي من هنا (السياسات ودوال الترحيل)، فالقفل في مكان واحد
create or replace function public.app_can(t uuid, module text, action text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mfa_ok() and exists (
    select 1 from memberships m join roles r on r.id = m.role_id
     where m.tenant_id = t and m.user_id = auth.uid() and m.status = 'active'
       and (r.key = 'owner' or coalesce(r.permissions -> module, '[]'::jsonb) ? action)
  ) and (action in ('view', 'all') or public.app_tenant_open(t));
$$;

-- للشريط اللي بيظهر جوه المعرض
create or replace function public.my_subscription(p_tenant uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('state', app_tenant_state(t.id), 'trial_ends_at', t.trial_ends_at, 'paid_until', t.paid_until)
    from tenants t where t.id = p_tenant and app_is_member(p_tenant);
$$;

create or replace function public.app_guard_subscription() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not app_is_platform_admin()
     and (new.subscription_status, new.trial_ends_at, new.plan_id, new.paid_until, new.created_at, new.id)
         is distinct from (old.subscription_status, old.trial_ends_at, old.plan_id, old.paid_until, old.created_at, old.id) then
    raise exception 'الاشتراك بيتغيّر من إدارة المنصة بس';
  end if;
  return new;
end $$;

create or replace function public.app_plan_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int; n int;
begin
  if tg_table_name = 'memberships' then
    if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then return new; end if;
    select p.max_users into lim from tenants t join plans p on p.id = t.plan_id where t.id = new.tenant_id;
    select count(*) into n from memberships where tenant_id = new.tenant_id and status = 'active' and user_id <> new.user_id;
    if lim is not null and n >= lim then raise exception 'وصلت لأقصى عدد مستخدمين في باقتك. كلّمنا لترقية الباقة'; end if;
  else
    if not new.is_active or (tg_op = 'UPDATE' and old.is_active) then return new; end if;
    select p.max_branches into lim from tenants t join plans p on p.id = t.plan_id where t.id = new.tenant_id;
    select count(*) into n from branches where tenant_id = new.tenant_id and is_active and id <> new.id;
    if lim is not null and n >= lim then raise exception 'وصلت لأقصى عدد فروع في باقتك. كلّمنا لترقية الباقة'; end if;
  end if;
  return new;
end $$;
drop trigger if exists memberships_plan_limit on public.memberships;
create trigger memberships_plan_limit before insert or update on public.memberships for each row execute function public.app_plan_limits();
drop trigger if exists branches_plan_limit on public.branches;
create trigger branches_plan_limit before insert or update on public.branches for each row execute function public.app_plan_limits();

-- نفس حارس 21 مع السماح لأدمن المنصة (علشان يعيّن مالك)
create or replace function public.app_guard_owner_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare t uuid := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end; owner_role uuid;
begin
  if tg_op = 'UPDATE' and (new.tenant_id, new.user_id) is distinct from (old.tenant_id, old.user_id) then
    raise exception 'مينفعش تنقل موظف لحساب أو معرض تاني';
  end if;
  if auth.uid() is null or app_is_owner(t) or app_is_platform_admin()
     or (tg_op = 'INSERT' and not exists (select 1 from memberships where tenant_id = t)) then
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

-- ───── دوال الأدمن ─────
create or replace function public.platform_subscribers() returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select case when app_is_platform_admin() then coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]') end from (
    select jsonb_build_object(
      'id', t.id, 'name', t.name, 'status', t.subscription_status, 'state', app_tenant_state(t.id), 'trial_ends_at', t.trial_ends_at, 'paid_until', t.paid_until, 'created_at', t.created_at,
      'plan_id', t.plan_id, 'plan', pl.name, 'price', pl.monthly_price, 'max_users', pl.max_users, 'max_branches', pl.max_branches,
      'commercial_register', t.commercial_register, 'tax_card', t.tax_card,
      'owner_name', o.full_name, 'owner_email', o.email, 'owner_phone', o.phone, 'owner_is_admin', coalesce(o.is_platform_admin, false),
      'contact_name', a.contact_name, 'contact_phone', a.contact_phone, 'contact_email', a.contact_email, 'city', a.city, 'notes', a.notes,
      'users', (select count(*) from memberships m where m.tenant_id = t.id and m.status = 'active'),
      'branches', (select count(*) from branches b where b.tenant_id = t.id and b.is_active),
      'cars', (select count(*) from cars c where c.tenant_id = t.id),
      'sales_30d', (select count(*) from sales s where s.tenant_id = t.id and s.status = 'posted' and s.sale_date > current_date - 30),
      'last_activity', (select max(l.at) from audit_log l where l.tenant_id = t.id)) x
    from tenants t left join plans pl on pl.id = t.plan_id left join tenant_admin a on a.tenant_id = t.id
    left join lateral (select p.full_name, u.email, p.phone, p.is_platform_admin from memberships m join roles r on r.id = m.role_id join profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
       where m.tenant_id = t.id and r.key = 'owner' and m.status = 'active' order by p.is_platform_admin, m.created_at limit 1) o on true) s;
$$;

create or replace function public.platform_record_payment(p_tenant uuid, p_plan uuid, p_amount numeric, p_months int, p_paid_at date default current_date,
  p_method text default 'cash', p_reference text default null, p_notes text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare t tenants; f date; e date; r uuid;
begin
  if not app_is_platform_admin() then raise exception 'غير مسموح'; end if;
  if p_months is null or p_months not between 1 and 36 then raise exception 'المدة من شهر لـ 36 شهر'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'اكتب المبلغ'; end if;
  select * into t from tenants where id = p_tenant for update;
  if t.id is null then raise exception 'المعرض مش موجود'; end if;
  f := greatest(coalesce(t.paid_until + 1, p_paid_at), p_paid_at);
  e := (f + make_interval(months => p_months))::date - 1;
  insert into subscription_payments(tenant_id, plan_id, amount, months, paid_at, period_from, period_to, method, reference, notes, prev_paid_until, prev_status, prev_plan_id)
  values (p_tenant, p_plan, p_amount, p_months, p_paid_at, f, e, p_method, p_reference, p_notes, t.paid_until, t.subscription_status, t.plan_id) returning id into r;
  update tenants set plan_id = p_plan, subscription_status = 'active', paid_until = e where id = p_tenant;
  return r;
end $$;

create or replace function public.platform_void_payment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p subscription_payments;
begin
  if not app_is_platform_admin() then raise exception 'غير مسموح'; end if;
  select * into p from subscription_payments where id = p_id;
  if p.id is null then raise exception 'الدفعة مش موجودة'; end if;
  perform 1 from tenants where id = p.tenant_id for update;
  if p.voided_at is not null then raise exception 'الدفعة دي ملغية قبل كده'; end if;
  if p.id is distinct from (select id from subscription_payments where tenant_id = p.tenant_id and voided_at is null order by period_to desc, created_at desc limit 1) then
    raise exception 'ينفع تلغي آخر دفعة بس';
  end if;
  update subscription_payments set voided_at = now() where id = p_id;
  update tenants set paid_until = p.prev_paid_until, subscription_status = p.prev_status, plan_id = p.prev_plan_id where id = p.tenant_id;
end $$;

-- تعيين مالك بإيميل متسجل. ولو أدمن المنصة كان عضو في المعرض بيخرج منه، علشان حسابه يفضل للإدارة بس.
create or replace function public.platform_set_owner(p_tenant uuid, p_email text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare u uuid; r uuid;
begin
  if not app_is_platform_admin() then raise exception 'غير مسموح'; end if;
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then raise exception 'مفيش حساب بالإيميل ده. خليه يعمل حساب الأول من صفحة التسجيل'; end if;
  if exists (select 1 from profiles where id = u and is_platform_admin) then raise exception 'حساب أدمن المنصة مينفعش يبقى مالك معرض'; end if;
  select id into r from roles where tenant_id = p_tenant and key = 'owner';
  if r is null then raise exception 'المعرض مش موجود'; end if;
  insert into memberships(tenant_id, user_id, role_id) values (p_tenant, u, r)
  on conflict (tenant_id, user_id) do update set role_id = excluded.role_id, status = 'active';
  delete from memberships m using profiles p where m.tenant_id = p_tenant and p.id = m.user_id and p.is_platform_admin;
end $$;

do $$ declare f text; t text; begin
  foreach f in array array['app_tenant_state(uuid)','app_tenant_open(uuid)','app_plan_limits()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['my_subscription(uuid)','platform_subscribers()','platform_record_payment(uuid,uuid,numeric,int,date,text,text,text)','platform_void_payment(uuid)','platform_set_owner(uuid,text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop;
  foreach t in array array['tenant_admin','subscription_payments'] loop
    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t); end loop;
end $$;
notify pgrst, 'reload schema';
