-- =====================================================================
-- الأدوار والصلاحيات التفصيلية
--   * كل معرض عنده أدواره (11 دور افتراضي قابلين للتعديل)
--   * كل دور عنده صلاحيات لكل قسم: view / create / edit / delete / post
--   * مالك المنصة (Super Admin) على مستوى البروفايل
--   * بيانات الموظف: المسمى، القسم، الفرع، المدير المباشر، حالة الحساب
-- =====================================================================

-- ---------- 1) جدول الأدوار ----------
create table roles (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  key         text not null,
  name_ar     text not null,
  name_en     text not null,
  is_system   boolean not null default false,
  permissions jsonb not null default '{}'::jsonb,   -- {"cars": ["view","create"], ...}
  created_at  timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, key)
);

-- الأدوار الافتراضية لأي معرض
create or replace function app_seed_roles(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  all_modules text[] := array['dashboard','cars','purchases','expenses','reservations','sales','crm','parties',
                              'payments','settlements','cash_boxes','accounting','reports','settings','users'];
  full_perms jsonb := '{}'::jsonb;
  m text;
begin
  foreach m in array all_modules loop
    full_perms := full_perms || jsonb_build_object(m, '["view","create","edit","delete","post"]'::jsonb);
  end loop;

  insert into roles (tenant_id, key, name_ar, name_en, is_system, permissions) values
  (t, 'owner', 'مالك المعرض', 'Owner', true, full_perms),
  (t, 'general_manager', 'المدير العام', 'General Manager', true, full_perms),
  (t, 'branch_manager', 'مدير الفرع', 'Branch Manager', true, '{
     "dashboard":["view"], "cars":["view","create","edit","delete"], "purchases":["view","create","edit"],
     "expenses":["view","create","edit"], "reservations":["view","create","edit","delete","post"],
     "sales":["view","create","edit","delete"], "crm":["view","create","edit","delete"],
     "parties":["view","create","edit"], "payments":["view","create","edit"], "settlements":["view"],
     "cash_boxes":["view"], "accounting":["view"], "reports":["view"], "settings":["view"], "users":["view"]}'),
  (t, 'sales_manager', 'مدير المبيعات', 'Sales Manager', true, '{
     "dashboard":["view"], "cars":["view","edit"], "reservations":["view","create","edit","delete"],
     "sales":["view","create","edit","delete"], "crm":["view","create","edit","delete"],
     "parties":["view","create","edit"], "payments":["view","create"], "reports":["view"], "users":["view"]}'),
  (t, 'sales', 'موظف المبيعات', 'Sales Employee', true, '{
     "dashboard":["view"], "cars":["view"], "reservations":["view","create"], "sales":["view","create"],
     "crm":["view","create","edit"], "parties":["view","create","edit"]}'),
  (t, 'accountant', 'المحاسب', 'Accountant', true, '{
     "dashboard":["view"], "cars":["view"], "purchases":["view","create","edit","delete","post"],
     "expenses":["view","create","edit","delete","post"], "reservations":["view","post"],
     "sales":["view","edit","post"], "parties":["view","create","edit"],
     "payments":["view","create","edit","delete","post"], "settlements":["view","create","post"],
     "cash_boxes":["view","create","edit","post"], "accounting":["view","post"], "reports":["view"]}'),
  (t, 'inventory_manager', 'مسؤول المخزون', 'Inventory Manager', true, '{
     "dashboard":["view"], "cars":["view","create","edit","delete"], "purchases":["view"],
     "expenses":["view","create","edit"], "reservations":["view"], "parties":["view"]}'),
  (t, 'purchasing', 'مسؤول المشتريات', 'Purchasing Employee', true, '{
     "dashboard":["view"], "cars":["view","create","edit"], "purchases":["view","create","edit"],
     "expenses":["view"], "parties":["view","create","edit"]}'),
  (t, 'inspection', 'مسؤول الفحص', 'Inspection Employee', true, '{
     "cars":["view","edit"], "expenses":["view","create"]}'),
  (t, 'receptionist', 'موظف الاستقبال', 'Receptionist', true, '{
     "cars":["view"], "reservations":["view"], "crm":["view","create","edit"], "parties":["view","create"]}'),
  (t, 'marketing', 'مسؤول التسويق', 'Marketing Employee', true, '{
     "dashboard":["view"], "cars":["view"], "crm":["view","create","edit"], "reports":["view"]}')
  on conflict (tenant_id, key) do nothing;
end $$;
revoke execute on function app_seed_roles(uuid) from anon, public, authenticated;

-- ---------- 2) بيانات الموظف في العضوية ----------
alter table memberships
  add column role_id         uuid,
  add column status          text not null default 'active' check (status in ('active','suspended','disabled')),
  add column title           text,
  add column department      text,
  add column manager_user_id uuid references auth.users(id),
  add foreign key (tenant_id, role_id) references roles(tenant_id, id);

alter table profiles
  add column avatar_url        text,
  add column username          text unique check (username ~ '^[a-z0-9_.]{3,32}$'),
  add column is_platform_admin boolean not null default false,
  add column created_by_tenant uuid references tenants(id) on delete set null;

-- نقل البيانات الحالية: أدوار لكل معرض موجود وربط العضويات بيها
do $$
declare t uuid;
begin
  for t in select id from tenants loop
    perform app_seed_roles(t);
  end loop;
end $$;

update memberships m set
  role_id = r.id,
  status  = case when m.is_active then 'active' else 'suspended' end
from roles r
where r.tenant_id = m.tenant_id
  and r.key = case m.role::text when 'owner' then 'owner'
                                when 'manager' then 'general_manager'
                                when 'accountant' then 'accountant'
                                when 'sales' then 'sales'
                                else 'receptionist' end;

-- ---------- 3) دوال الصلاحيات ----------
create or replace function app_can(t uuid, module text, action text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from memberships m
      join roles r on r.id = m.role_id
     where m.tenant_id = t and m.user_id = auth.uid() and m.status = 'active'
       and (r.key = 'owner' or coalesce(r.permissions -> module, '[]'::jsonb) ? action)
  );
$$;

create or replace function app_is_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
     where m.tenant_id = t and m.user_id = auth.uid() and m.status = 'active'
  );
$$;

create or replace function app_is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_platform_admin from profiles where id = auth.uid()), false);
$$;

-- ---------- 4) تحويل الدوال الموجودة من الأدوار الثابتة للصلاحيات ----------
do $$
declare
  rec record;
  def text;
begin
  for rec in
    select * from (values
      ('add_cash_box',          'cash_boxes',   'create'),
      ('post_purchase',         'purchases',    'post'),
      ('receive_consignment',   'cars',         'edit'),
      ('post_car_expense',      'expenses',     'post'),
      ('post_sale',             'sales',        'post'),
      ('post_payment',          'payments',     'post'),
      ('post_settlement',       'settlements',  'post'),
      ('reverse_entry',         'accounting',   'post'),
      ('return_consignment',    'cars',         'edit'),
      ('forfeit_reservation',   'reservations', 'post'),
      ('transfer_between_boxes','cash_boxes',   'post')
    ) as v(fname, module, action)
  loop
    select pg_get_functiondef(p.oid) into def
      from pg_proc p where p.proname = rec.fname and p.pronamespace = 'public'::regnamespace;
    def := regexp_replace(def,
             'app_has_role\(([^,]+),\s*array\[[^]]*\]::member_role\[\]\)',
             format('app_can(\1, %L, %L)', rec.module, rec.action), 'g');
    execute def;
  end loop;
end $$;

-- إلغاء البيع: صلاحية ترحيل البيع (القيد العكسي جواه بيتعمل باسم المعرض)
create or replace function cancel_sale(p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare s sales; j journal_entries; e uuid;
begin
  select * into s from sales where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_can(s.tenant_id, 'sales', 'post') then raise exception 'غير مسموح'; end if;
  if s.status <> 'posted' then raise exception 'البيع مش مرحّل'; end if;
  select * into j from journal_entries where id = s.journal_entry_id;

  insert into journal_entries (tenant_id, entry_date, description, source_type, source_id, reverses_entry_id)
  values (j.tenant_id, current_date, 'عكس قيد رقم ' || j.entry_no || ': ' || p_reason, 'reversal', j.source_id, j.id)
  returning id into e;
  insert into journal_lines (tenant_id, entry_id, account_id, debit, credit, party_id, car_id, memo)
  select tenant_id, e, account_id, credit, debit, party_id, car_id, 'عكس'
    from journal_lines where entry_id = j.id;

  perform set_config('app.posting', 'on', true);
  update sales set status = 'cancelled' where id = s.id;
  update cars  set status = 'available' where id = s.car_id;
  return e;
end $$;

-- إنشاء معرض: الأدوار الافتراضية والمستخدم مالك
create or replace function create_showroom(p_name text, p_branch_name text default 'الفرع الرئيسي')
returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; b uuid; cash_parent uuid; box_acc uuid; owner_role uuid;
begin
  if auth.uid() is null then raise exception 'لازم تسجيل دخول'; end if;

  insert into tenants (name) values (p_name) returning id into t;
  insert into branches (tenant_id, name) values (t, p_branch_name) returning id into b;
  perform app_seed_roles(t);
  select id into owner_role from roles where tenant_id = t and key = 'owner';
  insert into memberships (tenant_id, user_id, role_id) values (t, auth.uid(), owner_role);

  insert into accounts (tenant_id, code, name, type, system_key) values
    (t, '1100', 'النقدية والبنوك',              'asset',     'cash_parent'),
    (t, '1200', 'مديونيات الأطراف لنا',          'asset',     'receivables'),
    (t, '1300', 'مخزون العربيات',               'asset',     'inventory'),
    (t, '2100', 'مديونيات علينا للأطراف',        'liability', 'payables'),
    (t, '3100', 'رأس المال',                    'equity',    'capital'),
    (t, '4100', 'إيراد بيع عربيات',             'revenue',   'sales_revenue'),
    (t, '4200', 'إيراد عربيات الأمانة',          'revenue',   'consignment_income'),
    (t, '4300', 'عمولات جهات التمويل',          'revenue',   'financing_commission_income'),
    (t, '4900', 'إيرادات أخرى',                 'revenue',   'other_income'),
    (t, '5100', 'تكلفة العربيات المباعة',        'expense',   'cogs'),
    (t, '5200', 'مصاريف عربيات الأمانة',         'expense',   'car_expenses'),
    (t, '5300', 'عمولات السماسرة',               'expense',   'broker_commissions'),
    (t, '5900', 'مصاريف عامة',                  'expense',   'general_expenses');

  select id into cash_parent from accounts where tenant_id = t and system_key = 'cash_parent';
  insert into accounts (tenant_id, code, name, type, parent_id)
  values (t, '1101', 'الخزنة الرئيسية', 'asset', cash_parent) returning id into box_acc;
  insert into cash_boxes (tenant_id, branch_id, name, kind, account_id)
  values (t, b, 'الخزنة الرئيسية', 'cash', box_acc);
  return t;
end $$;

-- ---------- 5) إدارة الموظفين ----------
-- آخر مالك نشط ما يتشالش
create or replace function app_guard_last_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner_role uuid;
begin
  select id into owner_role from roles where tenant_id = old.tenant_id and key = 'owner';
  if old.role_id = owner_role and old.status = 'active'
     and (tg_op = 'DELETE' or new.role_id is distinct from owner_role or new.status <> 'active')
     and not exists (select 1 from memberships m
                      where m.tenant_id = old.tenant_id and m.role_id = owner_role
                        and m.status = 'active' and m.user_id <> old.user_id) then
    raise exception 'لازم يفضل في المعرض مالك واحد على الأقل. ضيف مالك تاني الأول';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- إضافة موظف عنده حساب بالفعل
drop function if exists add_member_by_email(uuid, text, member_role);
create or replace function add_member_by_email(p_tenant uuid, p_email text, p_role uuid,
                                               p_branch uuid default null, p_title text default null)
returns void language plpgsql security definer set search_path = public, auth as $$
declare u uuid;
begin
  if not app_can(p_tenant, 'users', 'edit') then raise exception 'غير مسموح'; end if;
  if not exists (select 1 from roles where id = p_role and tenant_id = p_tenant) then raise exception 'الدور غير موجود'; end if;
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then raise exception 'مفيش مستخدم مسجل بالإيميل ده'; end if;
  insert into memberships (tenant_id, user_id, role_id, branch_id, title)
  values (p_tenant, u, p_role, p_branch, p_title)
  on conflict (tenant_id, user_id) do update
    set role_id = excluded.role_id, branch_id = excluded.branch_id,
        title = coalesce(excluded.title, memberships.title), status = 'active';
end $$;

-- إنشاء حساب موظف جديد بكلمة سر من المعرض
create or replace function create_employee(p_tenant uuid, p_email text, p_password text, p_full_name text,
                                           p_role uuid, p_branch uuid default null, p_title text default null,
                                           p_department text default null, p_phone text default null,
                                           p_username text default null, p_manager uuid default null)
returns uuid language plpgsql security definer set search_path = public, auth, extensions as $$
declare u uuid := gen_random_uuid(); em text := lower(trim(p_email));
begin
  if not app_can(p_tenant, 'users', 'edit') then raise exception 'غير مسموح'; end if;
  if not exists (select 1 from roles where id = p_role and tenant_id = p_tenant) then raise exception 'الدور غير موجود'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'كلمة السر لازم تكون 8 حروف على الأقل'; end if;
  if exists (select 1 from auth.users where lower(email) = em) then
    raise exception 'الإيميل ده عنده حساب بالفعل؛ استخدم إضافة موظف موجود';
  end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', em,
          crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_full_name),
          now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), u, u::text,
          jsonb_build_object('sub', u::text, 'email', em, 'email_verified', true), 'email', now(), now());

  update profiles set full_name = coalesce(p_full_name, full_name), phone = p_phone,
                      username = nullif(lower(trim(p_username)), ''), created_by_tenant = p_tenant
   where id = u;
  insert into memberships (tenant_id, user_id, role_id, branch_id, title, department, manager_user_id)
  values (p_tenant, u, p_role, p_branch, p_title, p_department, p_manager);
  return u;
end $$;

-- تعديل بيانات موظف وحالته ودوره
create or replace function update_employee(p_tenant uuid, p_user uuid, p_role uuid, p_status text,
                                           p_branch uuid default null, p_title text default null,
                                           p_department text default null, p_manager uuid default null,
                                           p_full_name text default null, p_phone text default null,
                                           p_username text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not app_can(p_tenant, 'users', 'edit') then raise exception 'غير مسموح'; end if;
  if not exists (select 1 from roles where id = p_role and tenant_id = p_tenant) then raise exception 'الدور غير موجود'; end if;
  update memberships set role_id = p_role, status = p_status, branch_id = p_branch, title = p_title,
                         department = p_department, manager_user_id = p_manager
   where tenant_id = p_tenant and user_id = p_user;
  if not found then raise exception 'الموظف مش في المعرض ده'; end if;
  -- البيانات الشخصية تتعدل بس للحسابات اللي المعرض ده عملها
  update profiles set full_name = coalesce(p_full_name, full_name), phone = p_phone,
                      username = nullif(lower(trim(p_username)), '')
   where id = p_user and created_by_tenant = p_tenant;
end $$;

-- تغيير كلمة سر موظف: بس للحسابات اللي المعرض عملها ومش عضوة في معرض تاني
create or replace function reset_employee_password(p_tenant uuid, p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if not app_can(p_tenant, 'users', 'edit') then raise exception 'غير مسموح'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'كلمة السر لازم تكون 8 حروف على الأقل'; end if;
  if not exists (select 1 from profiles where id = p_user and created_by_tenant = p_tenant)
     or exists (select 1 from memberships where user_id = p_user and tenant_id <> p_tenant) then
    raise exception 'كلمة السر بيغيرها صاحب الحساب بنفسه، لأن الحساب ده مش متعمل من المعرض';
  end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

-- قائمة الموظفين
drop function if exists list_members(uuid);
create or replace function list_members(p_tenant uuid)
returns table (user_id uuid, email text, full_name text, phone text, username text, avatar_url text,
               role_id uuid, role_key text, role_name_ar text, role_name_en text,
               status text, title text, department text, branch_id uuid, branch_name text,
               manager_user_id uuid, manager_name text, created_at timestamptz, last_sign_in_at timestamptz,
               managed_by_tenant boolean)
language sql stable security definer set search_path = public, auth as $$
  select m.user_id, u.email::text, p.full_name, p.phone, p.username, p.avatar_url,
         r.id, r.key, r.name_ar, r.name_en,
         m.status, m.title, m.department, m.branch_id, b.name,
         m.manager_user_id, mp.full_name, m.created_at, u.last_sign_in_at,
         (p.created_by_tenant = p_tenant
          and not exists (select 1 from memberships o where o.user_id = m.user_id and o.tenant_id <> p_tenant))
    from memberships m
    join auth.users u on u.id = m.user_id
    left join profiles p  on p.id = m.user_id
    left join roles r     on r.id = m.role_id
    left join branches b  on b.id = m.branch_id
    left join profiles mp on mp.id = m.manager_user_id
   where m.tenant_id = p_tenant and app_can(p_tenant, 'users', 'view')
   order by m.created_at;
$$;

-- حماية الأدوار: دور المالك ثابت، والأدوار الأساسية ما تتحذفش
create or replace function app_guard_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' and old.is_system then raise exception 'الأدوار الأساسية ما تتحذفش'; end if;
  if tg_op = 'UPDATE' and old.key = 'owner' and new.permissions <> old.permissions then
    raise exception 'صلاحيات المالك ثابتة';
  end if;
  if tg_op = 'UPDATE' and new.key <> old.key then raise exception 'مفتاح الدور ثابت'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger roles_guard before update or delete on roles for each row execute function app_guard_roles();
create trigger roles_audit after insert or update or delete on roles for each row execute function app_audit();

-- ---------- 6) السياسات ----------
-- حذف السياسات القديمة اللي بتستخدم الأدوار الثابتة
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on %I', r.policyname, r.tablename);
  end loop;
end $$;

alter table roles enable row level security;

-- سياسات القراءة والكتابة لكل جدول حسب القسم
do $$
declare
  rec record;
begin
  for rec in
    select * from (values
      -- الجدول            القسم           القراءة لأي عضو؟
      ('parties',          'parties',      false),
      ('cars',             'cars',         true),
      ('car_files',        'cars',         true),
      ('car_status_history','cars',        true),
      ('reservations',     'reservations', true),
      ('sales',            'sales',        false),
      ('car_purchases',    'purchases',    false),
      ('car_expenses',     'expenses',     false),
      ('payments',         'payments',     false),
      ('settlements',      'settlements',  false),
      ('cash_boxes',       'cash_boxes',   true),
      ('accounts',         'accounting',   true),
      ('branches',         'settings',     true),
      ('leads',            'crm',          false),
      ('lead_activities',  'crm',          false),
      ('car_requests',     'crm',          false)
    ) as v(tbl, module, member_read)
  loop
    if rec.member_read then
      execute format('create policy %I on %I for select to authenticated using (app_is_member(tenant_id))',
                     rec.tbl || '_read', rec.tbl);
    else
      execute format('create policy %I on %I for select to authenticated using (app_can(tenant_id, %L, ''view''))',
                     rec.tbl || '_read', rec.tbl, rec.module);
    end if;
    if rec.tbl <> 'car_status_history' then
      execute format('create policy %I on %I for insert to authenticated with check (app_can(tenant_id, %L, ''create''))',
                     rec.tbl || '_insert', rec.tbl, rec.module);
      execute format('create policy %I on %I for update to authenticated using (app_can(tenant_id, %L, ''edit'')) with check (app_can(tenant_id, %L, ''edit''))',
                     rec.tbl || '_update', rec.tbl, rec.module, rec.module);
      execute format('create policy %I on %I for delete to authenticated using (app_can(tenant_id, %L, ''delete''))',
                     rec.tbl || '_delete', rec.tbl, rec.module);
    end if;
  end loop;
end $$;

-- النشاط على العميل المحتمل جزء من التعديل عليه
drop policy lead_activities_insert on lead_activities;
create policy lead_activities_insert on lead_activities for insert to authenticated
  with check (app_can(tenant_id, 'crm', 'edit') or app_can(tenant_id, 'crm', 'create'));

-- القيود والتقارير المالية
create policy journal_entries_read on journal_entries for select to authenticated
  using (app_can(tenant_id, 'accounting', 'view'));
create policy journal_lines_read on journal_lines for select to authenticated
  using (app_can(tenant_id, 'accounting', 'view'));

-- الكتالوج
create policy catalog_read on car_catalog for select to authenticated
  using (tenant_id is null or app_is_member(tenant_id));
create policy catalog_write on car_catalog for all to authenticated
  using (tenant_id is not null and app_can(tenant_id, 'cars', 'edit'))
  with check (tenant_id is not null and app_can(tenant_id, 'cars', 'edit'));

-- المعرض
create policy tenants_read on tenants for select to authenticated
  using (app_is_member(id) or app_is_platform_admin());
create policy tenants_update on tenants for update to authenticated
  using (app_can(id, 'settings', 'edit') or app_is_platform_admin())
  with check (app_can(id, 'settings', 'edit') or app_is_platform_admin());

-- الأدوار والعضويات
create policy roles_read on roles for select to authenticated using (app_is_member(tenant_id));
create policy roles_insert on roles for insert to authenticated with check (app_can(tenant_id, 'users', 'edit'));
create policy roles_update on roles for update to authenticated
  using (app_can(tenant_id, 'users', 'edit')) with check (app_can(tenant_id, 'users', 'edit'));
create policy roles_delete on roles for delete to authenticated using (app_can(tenant_id, 'users', 'edit'));

create policy memberships_read on memberships for select to authenticated
  using (user_id = auth.uid() or app_can(tenant_id, 'users', 'view'));
create policy memberships_update on memberships for update to authenticated
  using (app_can(tenant_id, 'users', 'edit')) with check (app_can(tenant_id, 'users', 'edit'));
create policy memberships_delete on memberships for delete to authenticated
  using (app_can(tenant_id, 'users', 'edit'));

-- البروفايلات
create policy profiles_self on profiles for select to authenticated using (id = auth.uid());
create policy profiles_self_update on profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and is_platform_admin = app_is_platform_admin());
create policy profiles_colleagues on profiles for select to authenticated
  using (exists (select 1 from memberships m1 join memberships m2 on m1.tenant_id = m2.tenant_id
                 where m1.user_id = auth.uid() and m1.status = 'active' and m2.user_id = profiles.id));

-- الباقات وسجل التعديلات
create policy plans_read on plans for select to authenticated using (true);
create policy plans_admin on plans for all to authenticated
  using (app_is_platform_admin()) with check (app_is_platform_admin());
create policy audit_read on audit_log for select to authenticated
  using (app_can(tenant_id, 'users', 'edit'));

-- ---------- 7) لوحة مالك المنصة ----------
create or replace function platform_tenants()
returns table (id uuid, name text, subscription_status text, trial_ends_at timestamptz, created_at timestamptz,
               plan_name text, members bigint, cars bigint, sales_30d bigint, owner_email text)
language sql stable security definer set search_path = public, auth as $$
  select t.id, t.name, t.subscription_status, t.trial_ends_at, t.created_at, pl.name,
         (select count(*) from memberships m where m.tenant_id = t.id and m.status = 'active'),
         (select count(*) from cars c where c.tenant_id = t.id),
         (select count(*) from sales s where s.tenant_id = t.id and s.status = 'posted' and s.sale_date > current_date - 30),
         (select u.email::text from memberships m join roles r on r.id = m.role_id join auth.users u on u.id = m.user_id
           where m.tenant_id = t.id and r.key = 'owner' order by m.created_at limit 1)
    from tenants t left join plans pl on pl.id = t.plan_id
   where app_is_platform_admin()
   order by t.created_at desc;
$$;

-- ---------- 8) تنظيف الأعمدة والدوال القديمة ----------
drop function if exists app_has_role(uuid, member_role[]);
alter table memberships drop column role, drop column is_active;
alter table memberships alter column role_id set not null;
drop type member_role;

-- ---------- 9) الصلاحيات على الدوال ----------
revoke execute on all functions in schema public from anon, public;
grant execute on function app_can(uuid, text, text)                         to authenticated;
grant execute on function app_is_member(uuid)                               to authenticated;
grant execute on function app_is_platform_admin()                           to authenticated;
grant execute on function create_showroom(text, text)                       to authenticated;
grant execute on function cancel_sale(uuid, text)                           to authenticated;
grant execute on function add_member_by_email(uuid, text, uuid, uuid, text) to authenticated;
grant execute on function create_employee(uuid, text, text, text, uuid, uuid, text, text, text, text, uuid) to authenticated;
grant execute on function update_employee(uuid, uuid, uuid, text, uuid, text, text, uuid, text, text, text) to authenticated;
grant execute on function reset_employee_password(uuid, uuid, text)         to authenticated;
grant execute on function list_members(uuid)                               to authenticated;
grant execute on function platform_tenants()                                to authenticated;
revoke execute on function app_guard_roles()      from authenticated;
revoke execute on function app_guard_last_owner() from authenticated;
