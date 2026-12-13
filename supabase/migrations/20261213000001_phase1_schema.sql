-- =====================================================================
-- سيستم معارض العربيات (SaaS) — المرحلة الأولى
-- قاعدة البيانات: PostgreSQL على Supabase
--
-- المحتوى:
--   1) الأنواع
--   2) المنصة: الباقات، المعارض، الفروع، المستخدمين والعضويات
--   3) الأطراف والكتالوج والعربيات
--   4) دليل الحسابات والخزن ودفتر القيود
--   5) المستندات: شراء، مصاريف عربية، حجز، بيع، مقبوضات ومدفوعات، مقاصة
--   6) قفل المستندات المرحّلة وسجل التعديلات
--   7) دوال الترحيل (هي الطريق الوحيد للكتابة في القيود)
--   8) التقارير (كشف حساب طرف، أرصدة، ربحية العربية، أرصدة الخزن)
--   9) سياسات العزل (RLS)
--
-- قاعدة ذهبية: مفيش كتابة مباشرة في journal_entries / journal_lines.
-- كل حركة مالية بتتعمل من مستند "مسودة" وبعدين دالة ترحيل بتعمل القيد.
-- =====================================================================

create extension if not exists pgcrypto;

-- =====================================================================
-- 1) الأنواع
-- =====================================================================
create type member_role         as enum ('owner','manager','accountant','sales','viewer');
create type car_condition       as enum ('new','used');
create type ownership_type      as enum ('owned','consignment');            -- ملك المعرض / أمانة
create type car_status          as enum ('draft','available','reserved','sold','in_maintenance','returned_to_owner');
create type account_type        as enum ('asset','liability','equity','revenue','expense');
create type cash_box_kind       as enum ('cash','bank','wallet');
create type payment_direction   as enum ('in','out');
create type payment_method      as enum ('cash','bank_transfer','instapay','card');   -- الشيكات في المرحلة التانية
create type sale_type           as enum ('cash','financed','deferred');     -- كاش / تمويل بنك أو تطبيق / آجل
create type doc_status          as enum ('draft','posted','cancelled');
create type reservation_status  as enum ('active','converted','refunded','forfeited','expired');

-- =====================================================================
-- 2) المنصة
-- =====================================================================
create table plans (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  max_users       int,
  max_branches    int,
  max_active_cars int,
  monthly_price   numeric(12,2) not null default 0,
  created_at      timestamptz not null default now()
);

create table tenants (                                   -- المعرض المشترك
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  plan_id             uuid references plans(id),
  currency            char(3) not null default 'EGP',
  commercial_register text,
  tax_card            text,
  subscription_status text not null default 'trial'
                      check (subscription_status in ('trial','active','past_due','suspended','cancelled')),
  trial_ends_at       timestamptz default now() + interval '14 days',
  created_at          timestamptz not null default now()
);

create table branches (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  name       text not null,
  address    text,
  phone      text,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, id)
);

create table profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default '',
  phone      text,
  created_at timestamptz not null default now()
);

create table memberships (
  tenant_id  uuid not null references tenants(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       member_role not null,
  branch_id  uuid,                                     -- فاضي = كل الفروع
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id),
  foreign key (tenant_id, branch_id) references branches(tenant_id, id)
);

-- دوال مساعدة للصلاحيات (بتتستخدم في السياسات ودوال الترحيل)
create or replace function app_is_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    where m.tenant_id = t and m.user_id = auth.uid() and m.is_active
  );
$$;

create or replace function app_has_role(t uuid, roles member_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    where m.tenant_id = t and m.user_id = auth.uid() and m.is_active and m.role = any(roles)
  );
$$;

-- إنشاء بروفايل تلقائي مع كل مستخدم جديد
create or replace function app_on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_on_new_user();

-- =====================================================================
-- 3) الأطراف والكتالوج والعربيات
-- =====================================================================
create table parties (                                   -- أي جهة بنتعامل معاها
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references tenants(id) on delete cascade,
  name                text not null,
  phone               text,
  alt_phone           text,
  email               text,
  address             text,
  national_id         text,
  commercial_register text,
  is_customer         boolean not null default false,  -- عميل
  is_showroom         boolean not null default false,  -- معرض تاني
  is_supplier         boolean not null default false,  -- مورد (صيانة، نقل، ...)
  is_agent            boolean not null default false,  -- وكيل أو مستورد (للجديد)
  is_financier        boolean not null default false,  -- بنك أو تطبيق تمويل
  is_broker           boolean not null default false,  -- سمسار
  notes               text,
  created_by          uuid default auth.uid() references auth.users(id),
  created_at          timestamptz not null default now(),
  unique (tenant_id, id)
);
create index parties_phone_idx on parties (tenant_id, phone);
create index parties_name_idx  on parties (tenant_id, name);

create table car_catalog (                               -- فئات العربيات
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid references tenants(id) on delete cascade,   -- فاضي = كتالوج عام من المنصة
  make         text not null,
  model        text not null,
  trim         text,
  model_year   int check (model_year between 1950 and 2100),
  body_type    text,
  transmission text,
  fuel_type    text,
  engine_cc    int,
  created_at   timestamptz not null default now()
);

create table cars (
  id                      uuid primary key default gen_random_uuid(),
  tenant_id               uuid not null references tenants(id) on delete cascade,
  branch_id               uuid not null,
  catalog_id              uuid references car_catalog(id),
  make                    text not null,
  model                   text not null,
  trim                    text,
  model_year              int,
  condition               car_condition not null,
  vin                     text not null,              -- رقم الشاسيه
  engine_no               text,
  plate_no                text,
  color                   text,
  mileage_km              int check (mileage_km >= 0),
  ownership               ownership_type not null default 'owned',
  owner_party_id          uuid,                       -- صاحب العربية لو أمانة
  consignment_net_price   numeric(14,2),              -- المبلغ المتفق يتدفع لصاحبها عند البيع
  consignment_received_at date,
  asking_price            numeric(14,2),
  min_price               numeric(14,2),
  status                  car_status not null default 'draft',
  warranty_until          date,
  acquired_at             date,
  notes                   text,
  created_by              uuid default auth.uid() references auth.users(id),
  created_at              timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id)      references branches(tenant_id, id),
  foreign key (tenant_id, owner_party_id) references parties(tenant_id, id),
  check (
    (ownership = 'owned' and owner_party_id is null)
    or (ownership = 'consignment' and owner_party_id is not null and consignment_net_price is not null)
  )
);
-- نفس الشاسيه ممكن يرجع المعرض بعد ما اتباع، لكن مايتكررش وهو في المخزون
create unique index cars_vin_in_stock on cars (tenant_id, vin)
  where status not in ('sold','returned_to_owner');
create index cars_status_idx on cars (tenant_id, status);

create table car_status_history (
  id          bigint generated always as identity primary key,
  tenant_id   uuid not null,
  car_id      uuid not null,
  from_status car_status,
  to_status   car_status not null,
  changed_by  uuid default auth.uid(),
  changed_at  timestamptz not null default now(),
  foreign key (tenant_id, car_id) references cars(tenant_id, id) on delete cascade
);

create or replace function app_log_car_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into car_status_history (tenant_id, car_id, from_status, to_status)
    values (new.tenant_id, new.id, case when tg_op = 'UPDATE' then old.status end, new.status);
  end if;
  return new;
end $$;

create trigger cars_status_log
  after insert or update of status on cars
  for each row execute function app_log_car_status();

create table car_files (                                 -- صور وأوراق العربية (الملف نفسه في Storage)
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null,
  car_id       uuid not null,
  kind         text not null check (kind in ('photo','license','contract','power_of_attorney','inspection','other')),
  storage_path text not null,
  uploaded_by  uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  foreign key (tenant_id, car_id) references cars(tenant_id, id) on delete cascade
);

-- =====================================================================
-- 4) دليل الحسابات والخزن ودفتر القيود
-- =====================================================================
create table accounts (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  name       text not null,
  type       account_type not null,
  system_key text,            -- مفتاح ثابت للحسابات اللي السيستم بيقيد عليها تلقائيًا
  parent_id  uuid,
  is_active  boolean not null default true,
  unique (tenant_id, id),
  unique (tenant_id, code),
  unique (tenant_id, system_key),
  foreign key (tenant_id, parent_id) references accounts(tenant_id, id)
);

create table cash_boxes (                                -- الخزن والبنوك والمحافظ
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  branch_id  uuid,
  name       text not null,
  kind       cash_box_kind not null,
  account_id uuid not null,   -- كل خزنة ليها حساب خاص بيها
  is_active  boolean not null default true,
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id)  references branches(tenant_id, id),
  foreign key (tenant_id, account_id) references accounts(tenant_id, id)
);

create table journal_entries (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references tenants(id) on delete cascade,
  entry_no          bigint generated always as identity,
  entry_date        date not null default current_date,
  description       text not null,
  source_type       text not null check (source_type in
                    ('purchase','car_expense','sale','payment','settlement','opening','manual','reversal')),
  source_id         uuid,
  reverses_entry_id uuid,
  created_by        uuid default auth.uid(),
  created_at        timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, reverses_entry_id) references journal_entries(tenant_id, id)
);
create index journal_entries_source_idx on journal_entries (tenant_id, source_type, source_id);

create table journal_lines (
  id         bigint generated always as identity primary key,
  tenant_id  uuid not null,
  entry_id   uuid not null,
  account_id uuid not null,
  debit      numeric(14,2) not null default 0 check (debit  >= 0),
  credit     numeric(14,2) not null default 0 check (credit >= 0),
  party_id   uuid,            -- الطرف (لكشف الحساب)
  car_id     uuid,            -- العربية (لربحية العربية)
  memo       text,
  check ((debit > 0) <> (credit > 0)),
  foreign key (tenant_id, entry_id)   references journal_entries(tenant_id, id),
  foreign key (tenant_id, account_id) references accounts(tenant_id, id),
  foreign key (tenant_id, party_id)   references parties(tenant_id, id),
  foreign key (tenant_id, car_id)     references cars(tenant_id, id)
);
create index journal_lines_entry_idx on journal_lines (entry_id);
create index journal_lines_party_idx on journal_lines (tenant_id, party_id) where party_id is not null;
create index journal_lines_car_idx   on journal_lines (tenant_id, car_id)   where car_id   is not null;

-- القيد لازم يكون متزن (يتفحص في آخر المعاملة)
create or replace function app_check_entry_balanced() returns trigger
language plpgsql security definer set search_path = public as $$
declare d numeric; c numeric; n int;
begin
  select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*)
    into d, c, n
    from journal_lines where entry_id = new.entry_id;
  if n < 2 or d <> c then
    raise exception 'القيد % غير متزن: مدين % / دائن %', new.entry_id, d, c;
  end if;
  return null;
end $$;

create constraint trigger journal_lines_balanced
  after insert on journal_lines
  deferrable initially deferred
  for each row execute function app_check_entry_balanced();

-- القيود لا تُعدَّل ولا تُحذف؛ التصحيح بقيد عكسي
create or replace function app_block_change() returns trigger
language plpgsql as $$
begin
  raise exception 'الجدول % لا يقبل تعديل أو حذف؛ استخدم قيد عكسي', tg_table_name;
end $$;

create trigger journal_entries_immutable before update or delete on journal_entries
  for each row execute function app_block_change();
create trigger journal_lines_immutable before update or delete on journal_lines
  for each row execute function app_block_change();

-- =====================================================================
-- 5) المستندات
-- =====================================================================
create table car_purchases (                             -- شراء عربية ملك المعرض
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null,
  car_id           uuid not null,
  seller_party_id  uuid not null,                     -- عميل أو معرض أو وكيل
  purchase_date    date not null default current_date,
  price            numeric(14,2) not null check (price > 0),
  status           doc_status not null default 'draft',
  journal_entry_id uuid,
  notes            text,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, car_id)           references cars(tenant_id, id),
  foreign key (tenant_id, seller_party_id)  references parties(tenant_id, id),
  foreign key (tenant_id, journal_entry_id) references journal_entries(tenant_id, id)
);
create unique index car_purchases_one_posted on car_purchases (car_id) where status = 'posted';

create table car_expenses (                              -- مصاريف على عربية بعينها
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null,
  car_id                uuid not null,
  expense_date          date not null default current_date,
  category              text not null check (category in
                        ('maintenance','transport','licensing','cleaning','inspection','other')),
  amount                numeric(14,2) not null check (amount > 0),
  paid_from_cash_box_id uuid,                         -- اتدفعت من خزنة
  vendor_party_id       uuid,                         -- أو على حساب مورد بالآجل
  charge_to_owner       boolean not null default false,  -- للأمانة: تتحمل على صاحب العربية
  status                doc_status not null default 'draft',
  journal_entry_id      uuid,
  notes                 text,
  created_by            uuid default auth.uid(),
  created_at            timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, car_id)                references cars(tenant_id, id),
  foreign key (tenant_id, paid_from_cash_box_id) references cash_boxes(tenant_id, id),
  foreign key (tenant_id, vendor_party_id)       references parties(tenant_id, id),
  foreign key (tenant_id, journal_entry_id)      references journal_entries(tenant_id, id),
  check ((paid_from_cash_box_id is null) <> (vendor_party_id is null))
);

create table reservations (                              -- حجز عربية بعربون
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  car_id      uuid not null,
  party_id    uuid not null,
  amount      numeric(14,2) not null check (amount > 0),
  reserved_at timestamptz not null default now(),
  expires_at  timestamptz,
  status      reservation_status not null default 'active',
  sale_id     uuid,
  notes       text,
  created_by  uuid default auth.uid(),
  unique (tenant_id, id),
  foreign key (tenant_id, car_id)   references cars(tenant_id, id),
  foreign key (tenant_id, party_id) references parties(tenant_id, id)
);
create unique index reservations_one_active on reservations (car_id) where status = 'active';

create table sales (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid not null,
  branch_id            uuid not null,
  car_id               uuid not null,
  customer_party_id    uuid not null,
  sale_date            date not null default current_date,
  sale_type            sale_type not null,
  sale_price           numeric(14,2) not null check (sale_price > 0),
  financier_party_id   uuid,                                   -- البنك أو تطبيق التمويل
  financed_amount      numeric(14,2) not null default 0 check (financed_amount >= 0),
  financier_commission numeric(14,2) not null default 0 check (financier_commission >= 0),
  salesperson_id       uuid references auth.users(id),
  broker_party_id      uuid,
  broker_commission    numeric(14,2) not null default 0 check (broker_commission >= 0),
  status               doc_status not null default 'draft',
  journal_entry_id     uuid,
  notes                text,
  created_by           uuid default auth.uid(),
  created_at           timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id)          references branches(tenant_id, id),
  foreign key (tenant_id, car_id)             references cars(tenant_id, id),
  foreign key (tenant_id, customer_party_id)  references parties(tenant_id, id),
  foreign key (tenant_id, financier_party_id) references parties(tenant_id, id),
  foreign key (tenant_id, broker_party_id)    references parties(tenant_id, id),
  foreign key (tenant_id, journal_entry_id)   references journal_entries(tenant_id, id),
  check (financed_amount <= sale_price),
  check (sale_type <> 'financed' or (financier_party_id is not null and financed_amount > 0)),
  check (sale_type =  'financed' or (financier_party_id is null and financed_amount = 0 and financier_commission = 0)),
  check (broker_commission = 0 or broker_party_id is not null)
);
create unique index sales_one_posted_per_car on sales (car_id) where status = 'posted';

alter table reservations
  add foreign key (tenant_id, sale_id) references sales(tenant_id, id);

create table payments (                                  -- مقبوضات ومدفوعات
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null,
  direction        payment_direction not null,         -- in = قبض، out = صرف
  party_id         uuid not null,
  cash_box_id      uuid not null,
  amount           numeric(14,2) not null check (amount > 0),
  method           payment_method not null default 'cash',
  payment_date     date not null default current_date,
  reference        text,                               -- رقم التحويل أو الإيصال
  -- على أنهي حساب: مديونية الطرف لنا أو مديونيتنا له
  against          text not null check (against in ('receivables','payables')),
  car_id           uuid,
  sale_id          uuid,
  reservation_id   uuid,
  status           doc_status not null default 'draft',
  journal_entry_id uuid,
  notes            text,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, party_id)         references parties(tenant_id, id),
  foreign key (tenant_id, cash_box_id)      references cash_boxes(tenant_id, id),
  foreign key (tenant_id, car_id)           references cars(tenant_id, id),
  foreign key (tenant_id, sale_id)          references sales(tenant_id, id),
  foreign key (tenant_id, reservation_id)   references reservations(tenant_id, id),
  foreign key (tenant_id, journal_entry_id) references journal_entries(tenant_id, id)
);

create table settlements (                               -- مقاصة بين اللي لينا واللي علينا لنفس الطرف
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null,
  party_id         uuid not null,
  amount           numeric(14,2) not null check (amount > 0),
  settlement_date  date not null default current_date,
  status           doc_status not null default 'draft',
  journal_entry_id uuid,
  notes            text,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, party_id)         references parties(tenant_id, id),
  foreign key (tenant_id, journal_entry_id) references journal_entries(tenant_id, id)
);

-- =====================================================================
-- 6) قفل المستندات المرحّلة + سجل التعديلات
-- =====================================================================
-- المستند بعد الترحيل مايتعدلش ولا يتحذف إلا من خلال دوال الترحيل
create or replace function app_lock_posted() returns trigger
language plpgsql as $$
begin
  if old.status <> 'draft' and coalesce(current_setting('app.posting', true), '') <> 'on' then
    raise exception 'المستند % مرحّل أو ملغي ولا يمكن تعديله', old.id;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger car_purchases_lock before update or delete on car_purchases for each row execute function app_lock_posted();
create trigger car_expenses_lock  before update or delete on car_expenses  for each row execute function app_lock_posted();
create trigger sales_lock         before update or delete on sales         for each row execute function app_lock_posted();
create trigger payments_lock      before update or delete on payments      for each row execute function app_lock_posted();
create trigger settlements_lock   before update or delete on settlements   for each row execute function app_lock_posted();

create table audit_log (
  id         bigint generated always as identity primary key,
  tenant_id  uuid,
  table_name text not null,
  row_id     text,
  action     text not null,
  old_data   jsonb,
  new_data   jsonb,
  actor      uuid default auth.uid(),
  at         timestamptz not null default now()
);
create index audit_log_tenant_idx on audit_log (tenant_id, at desc);

create or replace function app_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
        n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  insert into audit_log (tenant_id, table_name, row_id, action, old_data, new_data)
  values (coalesce(n->>'tenant_id', o->>'tenant_id')::uuid, tg_table_name,
          coalesce(n->>'id', o->>'id'), tg_op, o, n);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['parties','cars','car_purchases','car_expenses','reservations',
                           'sales','payments','settlements','cash_boxes','accounts','memberships']
  loop
    execute format('create trigger %I_audit after insert or update or delete on %I
                    for each row execute function app_audit()', t, t);
  end loop;
end $$;

-- =====================================================================
-- 7) دوال الترحيل
-- =====================================================================
-- مساعدات داخلية (مقفولة على المستخدمين)
create or replace function app_acc(t uuid, key text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare a uuid;
begin
  select id into a from accounts where tenant_id = t and system_key = key;
  if a is null then raise exception 'الحساب % غير موجود للمعرض', key; end if;
  return a;
end $$;

create or replace function app_new_entry(t uuid, d date, descr text, src text, src_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare e uuid;
begin
  insert into journal_entries (tenant_id, entry_date, description, source_type, source_id)
  values (t, d, descr, src, src_id) returning id into e;
  return e;
end $$;

-- سطر قيد: مبلغ موجب = مدين، سالب = دائن، صفر = يتجاهل
create or replace function app_line(t uuid, e uuid, acc uuid, amt numeric,
                                    p uuid default null, c uuid default null, m text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(amt, 0) = 0 then return; end if;
  insert into journal_lines (tenant_id, entry_id, account_id, debit, credit, party_id, car_id, memo)
  values (t, e, acc, greatest(amt, 0), greatest(-amt, 0), p, c, m);
end $$;

revoke execute on function app_acc(uuid, text)                                        from public, anon, authenticated;
revoke execute on function app_new_entry(uuid, date, text, text, uuid)                from public, anon, authenticated;
revoke execute on function app_line(uuid, uuid, uuid, numeric, uuid, uuid, text)       from public, anon, authenticated;

-- إنشاء معرض جديد: المعرض + الفرع الرئيسي + دليل الحسابات + الخزنة الرئيسية + المستخدم كمالك
create or replace function create_showroom(p_name text, p_branch_name text default 'الفرع الرئيسي')
returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; b uuid; cash_parent uuid; box_acc uuid;
begin
  if auth.uid() is null then raise exception 'لازم تسجيل دخول'; end if;

  insert into tenants (name) values (p_name) returning id into t;
  insert into branches (tenant_id, name) values (t, p_branch_name) returning id into b;
  insert into memberships (tenant_id, user_id, role) values (t, auth.uid(), 'owner');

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

-- إضافة خزنة أو حساب بنك أو محفظة
create or replace function add_cash_box(p_tenant uuid, p_name text, p_kind cash_box_kind, p_branch uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare parent uuid; acc uuid; box uuid; next_code text;
begin
  if not app_has_role(p_tenant, array['owner','manager']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  parent := app_acc(p_tenant, 'cash_parent');
  select (coalesce(max(code::int), 1100) + 1)::text into next_code
    from accounts where tenant_id = p_tenant and parent_id = parent;
  insert into accounts (tenant_id, code, name, type, parent_id)
  values (p_tenant, next_code, p_name, 'asset', parent) returning id into acc;
  insert into cash_boxes (tenant_id, branch_id, name, kind, account_id)
  values (p_tenant, p_branch, p_name, p_kind, acc) returning id into box;
  return box;
end $$;

-- ترحيل شراء: مدين مخزون (على العربية) / دائن مديونية علينا للبائع
create or replace function post_purchase(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r car_purchases; c cars; e uuid;
begin
  select * into r from car_purchases where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_has_role(r.tenant_id, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if r.status <> 'draft' then raise exception 'المستند مش مسودة'; end if;

  select * into c from cars where id = r.car_id for update;
  if c.ownership <> 'owned' then raise exception 'عربية الأمانة لا تُشترى؛ بتتسجل باستلام أمانة'; end if;

  perform set_config('app.posting', 'on', true);
  e := app_new_entry(r.tenant_id, r.purchase_date, 'شراء ' || c.make || ' ' || c.model || ' شاسيه ' || c.vin, 'purchase', r.id);
  perform app_line(r.tenant_id, e, app_acc(r.tenant_id, 'inventory'),  r.price, null,              c.id);
  perform app_line(r.tenant_id, e, app_acc(r.tenant_id, 'payables'),  -r.price, r.seller_party_id, c.id);

  update car_purchases set status = 'posted', journal_entry_id = e where id = r.id;
  update cars set status = case when status = 'draft' then 'available'::car_status else status end,
                  acquired_at = coalesce(acquired_at, r.purchase_date)
   where id = c.id;
  return e;
end $$;

-- استلام عربية أمانة: مفيش قيد، العربية بتتعرض بس
create or replace function receive_consignment(p_car uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c cars;
begin
  select * into c from cars where id = p_car for update;
  if not app_has_role(c.tenant_id, array['owner','manager','accountant','sales']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if c.ownership <> 'consignment' or c.status <> 'draft' then raise exception 'العربية مش أمانة في حالة مسودة'; end if;
  update cars set status = 'available', consignment_received_at = coalesce(consignment_received_at, current_date)
   where id = c.id;
end $$;

-- ترحيل مصروف عربية
--   ملك المعرض           : مدين مخزون (يزود تكلفة العربية)
--   أمانة على صاحبها      : مدين مديونية لنا على صاحب العربية
--   أمانة على المعرض      : مدين مصاريف عربيات الأمانة
--   الدائن: الخزنة أو المورد
create or replace function post_car_expense(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r car_expenses; c cars; e uuid; dr_acc uuid; dr_party uuid; cr_acc uuid;
begin
  select * into r from car_expenses where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_has_role(r.tenant_id, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if r.status <> 'draft' then raise exception 'المستند مش مسودة'; end if;
  select * into c from cars where id = r.car_id;
  if c.status in ('sold','returned_to_owner') then raise exception 'العربية خرجت من المخزون'; end if;

  if c.ownership = 'owned' then
    dr_acc := app_acc(r.tenant_id, 'inventory');
  elsif r.charge_to_owner then
    dr_acc := app_acc(r.tenant_id, 'receivables'); dr_party := c.owner_party_id;
  else
    dr_acc := app_acc(r.tenant_id, 'car_expenses');
  end if;

  if r.paid_from_cash_box_id is not null then
    select account_id into cr_acc from cash_boxes where id = r.paid_from_cash_box_id;
  else
    cr_acc := app_acc(r.tenant_id, 'payables');
  end if;

  perform set_config('app.posting', 'on', true);
  e := app_new_entry(r.tenant_id, r.expense_date, 'مصروف ' || r.category || ' على شاسيه ' || c.vin, 'car_expense', r.id);
  perform app_line(r.tenant_id, e, dr_acc,  r.amount, dr_party,          c.id);
  perform app_line(r.tenant_id, e, cr_acc, -r.amount, r.vendor_party_id, c.id);

  update car_expenses set status = 'posted', journal_entry_id = e where id = r.id;
  return e;
end $$;

-- ترحيل البيع
--   1) مدين العميل بسعر البيع
--   2) ملك المعرض: دائن إيراد البيع + (مدين تكلفة / دائن مخزون) بتكلفة العربية الفعلية
--      أمانة: دائن صاحب العربية بالمبلغ المتفق + الفرق إيراد أمانة
--   3) تمويل: نقل المبلغ الممول من مديونية العميل لمديونية جهة التمويل + عمولة التمويل
--   4) عمولة السمسار
--   المقدم والعربون والتحصيل بيتسجلوا كمقبوضات منفصلة على العميل
create or replace function post_sale(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare s sales; c cars; e uuid; t uuid; cost numeric; margin numeric;
begin
  select * into s from sales where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  t := s.tenant_id;
  if not app_has_role(t, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if s.status <> 'draft' then raise exception 'المستند مش مسودة'; end if;

  select * into c from cars where id = s.car_id for update;
  if c.status not in ('available','reserved','in_maintenance') then
    raise exception 'العربية مش متاحة للبيع (الحالة: %)', c.status;
  end if;

  perform set_config('app.posting', 'on', true);
  e := app_new_entry(t, s.sale_date, 'بيع ' || c.make || ' ' || c.model || ' شاسيه ' || c.vin, 'sale', s.id);

  perform app_line(t, e, app_acc(t, 'receivables'), s.sale_price, s.customer_party_id, c.id, 'سعر البيع');

  if c.ownership = 'owned' then
    select coalesce(sum(l.debit - l.credit), 0) into cost
      from journal_lines l
     where l.tenant_id = t and l.car_id = c.id and l.account_id = app_acc(t, 'inventory');
    perform app_line(t, e, app_acc(t, 'sales_revenue'), -s.sale_price, null, c.id);
    perform app_line(t, e, app_acc(t, 'cogs'),           cost,         null, c.id, 'تكلفة العربية');
    perform app_line(t, e, app_acc(t, 'inventory'),     -cost,         null, c.id);
  else
    margin := s.sale_price - c.consignment_net_price;
    perform app_line(t, e, app_acc(t, 'payables'), -c.consignment_net_price, c.owner_party_id, c.id, 'مستحق صاحب الأمانة');
    perform app_line(t, e, app_acc(t, 'consignment_income'), -margin, null, c.id, 'ربح الأمانة');
  end if;

  if s.sale_type = 'financed' then
    perform app_line(t, e, app_acc(t, 'receivables'),  s.financed_amount, s.financier_party_id, c.id, 'المبلغ الممول');
    perform app_line(t, e, app_acc(t, 'receivables'), -s.financed_amount, s.customer_party_id,  c.id, 'المبلغ الممول');
    perform app_line(t, e, app_acc(t, 'receivables'),  s.financier_commission, s.financier_party_id, c.id, 'عمولة التمويل');
    perform app_line(t, e, app_acc(t, 'financing_commission_income'), -s.financier_commission, null, c.id);
  end if;

  perform app_line(t, e, app_acc(t, 'broker_commissions'),  s.broker_commission, null,              c.id);
  perform app_line(t, e, app_acc(t, 'payables'),           -s.broker_commission, s.broker_party_id, c.id);

  update sales set status = 'posted', journal_entry_id = e where id = s.id;
  update cars  set status = 'sold' where id = c.id;
  update reservations set status = 'converted', sale_id = s.id
   where car_id = c.id and status = 'active';
  return e;
end $$;

-- ترحيل قبض أو صرف
--   قبض: مدين الخزنة / دائن الطرف
--   صرف: مدين الطرف / دائن الخزنة
create or replace function post_payment(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p payments; e uuid; box_acc uuid; party_acc uuid; dir_sign numeric;
begin
  select * into p from payments where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_has_role(p.tenant_id, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if p.status <> 'draft' then raise exception 'المستند مش مسودة'; end if;

  select account_id into box_acc from cash_boxes where id = p.cash_box_id;
  party_acc := app_acc(p.tenant_id, p.against);
  dir_sign := case when p.direction = 'in' then 1 else -1 end;

  perform set_config('app.posting', 'on', true);
  e := app_new_entry(p.tenant_id, p.payment_date,
                     case when p.direction = 'in' then 'قبض' else 'صرف' end || coalesce(' — ' || p.notes, ''),
                     'payment', p.id);
  perform app_line(p.tenant_id, e, box_acc,    dir_sign * p.amount, null,       p.car_id);
  perform app_line(p.tenant_id, e, party_acc, -dir_sign * p.amount, p.party_id, p.car_id);

  update payments set status = 'posted', journal_entry_id = e where id = p.id;
  return e;
end $$;

-- ترحيل مقاصة: يقفل جزء من اللي علينا قصاد جزء من اللي لينا عند نفس الطرف
create or replace function post_settlement(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare s settlements; e uuid;
begin
  select * into s from settlements where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_has_role(s.tenant_id, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if s.status <> 'draft' then raise exception 'المستند مش مسودة'; end if;

  perform set_config('app.posting', 'on', true);
  e := app_new_entry(s.tenant_id, s.settlement_date, 'مقاصة' || coalesce(' — ' || s.notes, ''), 'settlement', s.id);
  perform app_line(s.tenant_id, e, app_acc(s.tenant_id, 'payables'),     s.amount, s.party_id);
  perform app_line(s.tenant_id, e, app_acc(s.tenant_id, 'receivables'), -s.amount, s.party_id);

  update settlements set status = 'posted', journal_entry_id = e where id = s.id;
  return e;
end $$;

-- قيد عكسي لأي قيد
create or replace function reverse_entry(p_entry uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare j journal_entries; e uuid;
begin
  select * into j from journal_entries where id = p_entry;
  if not found then raise exception 'القيد غير موجود'; end if;
  if not app_has_role(j.tenant_id, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if exists (select 1 from journal_entries where reverses_entry_id = p_entry) then
    raise exception 'القيد ده اتعكس قبل كده';
  end if;

  insert into journal_entries (tenant_id, entry_date, description, source_type, source_id, reverses_entry_id)
  values (j.tenant_id, current_date, 'عكس قيد رقم ' || j.entry_no || ': ' || p_reason, 'reversal', j.source_id, j.id)
  returning id into e;

  insert into journal_lines (tenant_id, entry_id, account_id, debit, credit, party_id, car_id, memo)
  select tenant_id, e, account_id, credit, debit, party_id, car_id, 'عكس'
    from journal_lines where entry_id = p_entry;
  return e;
end $$;

-- إلغاء بيع مرحّل: قيد عكسي + رجوع العربية للمخزون
create or replace function cancel_sale(p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare s sales; e uuid;
begin
  select * into s from sales where id = p_id for update;
  if s.status <> 'posted' then raise exception 'البيع مش مرحّل'; end if;
  e := reverse_entry(s.journal_entry_id, p_reason);
  perform set_config('app.posting', 'on', true);
  update sales set status = 'cancelled' where id = s.id;
  update cars  set status = 'available' where id = s.car_id;
  return e;
end $$;

-- رجوع عربية الأمانة لصاحبها (مفيش قيد، إلا لو فيه مصاريف عليه بتتحصل كقبض عادي)
create or replace function return_consignment(p_car uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c cars;
begin
  select * into c from cars where id = p_car for update;
  if not app_has_role(c.tenant_id, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if c.ownership <> 'consignment' or c.status not in ('available','in_maintenance','draft') then
    raise exception 'العربية مش أمانة متاحة للإرجاع';
  end if;
  update cars set status = 'returned_to_owner' where id = c.id;
  update reservations set status = 'expired' where car_id = c.id and status = 'active';
end $$;

-- =====================================================================
-- 8) التقارير (بتحترم سياسات العزل لأنها security_invoker)
-- =====================================================================
-- كشف حساب طرف: موجب = الطرف مديون لنا، سالب = إحنا مديونين له
create view party_statement with (security_invoker = true) as
select l.tenant_id, l.party_id, j.entry_date, j.entry_no, j.description, a.system_key as side,
       l.car_id, l.debit, l.credit,
       sum(l.debit - l.credit) over (partition by l.tenant_id, l.party_id
                                     order by j.entry_date, j.entry_no, l.id) as running_balance
  from journal_lines l
  join journal_entries j on j.id = l.entry_id
  join accounts a        on a.id = l.account_id
 where l.party_id is not null and a.system_key in ('receivables','payables');

create view party_balances with (security_invoker = true) as
select p.tenant_id, p.id as party_id, p.name, p.phone,
       p.is_customer, p.is_showroom, p.is_supplier, p.is_agent, p.is_financier, p.is_broker,
       coalesce(x.receivable, 0)               as receivable,
       coalesce(x.payable, 0)                  as payable,
       coalesce(x.receivable, 0) - coalesce(x.payable, 0) as net_balance   -- موجب = الطرف مديون لنا
  from parties p
  left join (
    select l.party_id,
           sum(l.debit - l.credit) filter (where a.system_key = 'receivables') as receivable,
           sum(l.credit - l.debit) filter (where a.system_key = 'payables')    as payable
      from journal_lines l
      join accounts a on a.id = l.account_id
     where a.system_key in ('receivables','payables') and l.party_id is not null
     group by l.party_id
  ) x on x.party_id = p.id;

-- ربحية العربية وتكلفتها
create view car_profitability with (security_invoker = true) as
select c.tenant_id, c.id as car_id, c.make, c.model, c.model_year, c.vin, c.ownership, c.status,
       coalesce(sum(l.debit - l.credit) filter (where a.system_key = 'inventory'), 0)            as cost_in_stock,
       coalesce(sum(l.credit - l.debit) filter (where a.system_key in
                ('sales_revenue','consignment_income','financing_commission_income')), 0)       as revenue,
       coalesce(sum(l.debit - l.credit) filter (where a.system_key in
                ('cogs','car_expenses','broker_commissions')), 0)                               as costs,
       coalesce(sum(l.credit - l.debit) filter (where a.type = 'revenue'), 0)
     - coalesce(sum(l.debit - l.credit) filter (where a.type = 'expense'), 0)                  as profit
  from cars c
  left join journal_lines l on l.car_id = c.id
  left join accounts a      on a.id = l.account_id
 group by c.tenant_id, c.id;

create view cash_box_balances with (security_invoker = true) as
select b.tenant_id, b.id as cash_box_id, b.name, b.kind,
       coalesce(sum(l.debit - l.credit), 0) as balance
  from cash_boxes b
  left join journal_lines l on l.account_id = b.account_id
 group by b.tenant_id, b.id;

-- =====================================================================
-- 9) سياسات العزل (RLS)
-- =====================================================================
alter table tenants            enable row level security;
alter table branches           enable row level security;
alter table profiles           enable row level security;
alter table memberships        enable row level security;
alter table parties            enable row level security;
alter table car_catalog        enable row level security;
alter table cars               enable row level security;
alter table car_status_history enable row level security;
alter table car_files          enable row level security;
alter table accounts           enable row level security;
alter table cash_boxes         enable row level security;
alter table journal_entries    enable row level security;
alter table journal_lines      enable row level security;
alter table car_purchases      enable row level security;
alter table car_expenses       enable row level security;
alter table reservations       enable row level security;
alter table sales              enable row level security;
alter table payments           enable row level security;
alter table settlements        enable row level security;
alter table audit_log          enable row level security;
alter table plans              enable row level security;

-- الباقات: قراءة للكل
create policy plans_read on plans for select to authenticated using (true);

-- المعرض: الأعضاء يقروا، المالك يعدل (الإنشاء من create_showroom فقط)
create policy tenants_read   on tenants for select to authenticated using (app_is_member(id));
create policy tenants_update on tenants for update to authenticated
  using (app_has_role(id, array['owner']::member_role[]));

-- البروفايل: صاحبه يقرا ويعدل، وزمايله في نفس المعرض يقروا
create policy profiles_self on profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_colleagues on profiles for select to authenticated
  using (exists (select 1 from memberships m1 join memberships m2 on m1.tenant_id = m2.tenant_id
                 where m1.user_id = auth.uid() and m2.user_id = profiles.id));

-- العضويات: الأعضاء يقروا، المالك يدير
create policy memberships_read  on memberships for select to authenticated using (app_is_member(tenant_id));
create policy memberships_admin on memberships for all to authenticated
  using (app_has_role(tenant_id, array['owner']::member_role[]))
  with check (app_has_role(tenant_id, array['owner']::member_role[]));

-- الكتالوج: العام للكل، الخاص لأعضاء المعرض
create policy catalog_read  on car_catalog for select to authenticated
  using (tenant_id is null or app_is_member(tenant_id));
create policy catalog_write on car_catalog for all to authenticated
  using (tenant_id is not null and app_has_role(tenant_id, array['owner','manager','sales']::member_role[]))
  with check (tenant_id is not null and app_has_role(tenant_id, array['owner','manager','sales']::member_role[]));

-- القراءة لكل الأعضاء + الكتابة حسب الدور
do $$
declare
  t text;
  ops text[] := array['parties','cars','car_files','reservations','sales'];          -- المبيعات والتشغيل
  fin text[] := array['car_purchases','car_expenses','payments','settlements'];       -- الحسابات
  adm text[] := array['branches','cash_boxes','accounts'];                            -- الإعدادات
begin
  foreach t in array ops || fin || adm || array['car_status_history'] loop
    execute format('create policy %I_read on %I for select to authenticated using (app_is_member(tenant_id))', t, t);
  end loop;

  foreach t in array ops loop
    execute format($f$create policy %I_write on %I for all to authenticated
      using (app_has_role(tenant_id, array['owner','manager','accountant','sales']::member_role[]))
      with check (app_has_role(tenant_id, array['owner','manager','accountant','sales']::member_role[]))$f$, t, t);
  end loop;

  foreach t in array fin loop
    execute format($f$create policy %I_write on %I for all to authenticated
      using (app_has_role(tenant_id, array['owner','manager','accountant']::member_role[]))
      with check (app_has_role(tenant_id, array['owner','manager','accountant']::member_role[]))$f$, t, t);
  end loop;

  foreach t in array adm loop
    execute format($f$create policy %I_write on %I for all to authenticated
      using (app_has_role(tenant_id, array['owner','manager']::member_role[]))
      with check (app_has_role(tenant_id, array['owner','manager']::member_role[]))$f$, t, t);
  end loop;
end $$;

-- القيود: قراءة للإدارة والمحاسبين فقط، ومفيش أي سياسة كتابة (الكتابة من دوال الترحيل)
create policy journal_entries_read on journal_entries for select to authenticated
  using (app_has_role(tenant_id, array['owner','manager','accountant']::member_role[]));
create policy journal_lines_read on journal_lines for select to authenticated
  using (app_has_role(tenant_id, array['owner','manager','accountant']::member_role[]));

-- سجل التعديلات: للمالك فقط
create policy audit_read on audit_log for select to authenticated
  using (app_has_role(tenant_id, array['owner']::member_role[]));

-- دوال الترحيل متاحة للمستخدمين المسجلين (وكل دالة بتتأكد من الدور جواها)
grant execute on function create_showroom(text, text)                     to authenticated;
grant execute on function add_cash_box(uuid, text, cash_box_kind, uuid)   to authenticated;
grant execute on function post_purchase(uuid)                             to authenticated;
grant execute on function receive_consignment(uuid)                       to authenticated;
grant execute on function post_car_expense(uuid)                          to authenticated;
grant execute on function post_sale(uuid)                                 to authenticated;
grant execute on function post_payment(uuid)                              to authenticated;
grant execute on function post_settlement(uuid)                           to authenticated;
grant execute on function reverse_entry(uuid, text)                       to authenticated;
grant execute on function cancel_sale(uuid, text)                         to authenticated;
grant execute on function return_consignment(uuid)                        to authenticated;
