-- =====================================================================
-- النشرة: الأسعار الرسمية والأخبار والوكلاء، مشتركة لكل المعارض ويديرها صاحب المنصة
-- التحديثات اللي بيجيبها الذكاء الاصطناعي من النت بتستنى مراجعة قبل ما تتنشر
-- =====================================================================

create table bulletin_brands (
  id         uuid primary key default gen_random_uuid(),
  name_ar    text not null,
  name_en    text not null unique,
  agent_name text,
  hotline    text,
  website    text,
  sort       int not null default 100,
  active     boolean not null default true,
  refreshed_at timestamptz,
  created_at timestamptz not null default now()
);

create table bulletin_models (
  id               uuid primary key default gen_random_uuid(),
  brand_id         uuid not null references bulletin_brands(id) on delete cascade,
  model            text not null,
  trim             text not null default '',
  model_year       int not null,
  body_type        text,
  engine           text,
  transmission     text,
  specs            text,
  price            numeric(14,2),
  prev_price       numeric(14,2),
  price_updated_at timestamptz,
  source_url       text,
  active           boolean not null default true,
  unique (brand_id, model, trim, model_year)
);

create table bulletin_price_history (
  id       bigint generated always as identity primary key,
  model_id uuid not null references bulletin_models(id) on delete cascade,
  price    numeric(14,2) not null,
  at       timestamptz not null default now(),
  source   text
);

create table bulletin_branches (
  id       uuid primary key default gen_random_uuid(),
  brand_id uuid not null references bulletin_brands(id) on delete cascade,
  kind     text not null default 'showroom' check (kind in ('showroom','service','both')),
  city     text,
  address  text,
  phone    text
);

create table bulletin_news (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  summary      text,
  source_name  text,
  source_url   text unique,
  brand_id     uuid references bulletin_brands(id) on delete set null,
  published_at date,
  status       text not null default 'pending' check (status in ('pending','published','rejected')),
  created_at   timestamptz not null default now()
);

-- تحديثات أسعار لقاها الذكاء الاصطناعي ومستنية مراجعة
create table bulletin_pending (
  id         uuid primary key default gen_random_uuid(),
  brand_id   uuid not null references bulletin_brands(id) on delete cascade,
  model      text not null,
  trim       text not null default '',
  model_year int not null,
  price      numeric(14,2) not null,
  old_price  numeric(14,2),
  source_url text,
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  found_at   timestamptz not null default now()
);

-- لما السعر يتغير: نحفظ القديم والتاريخ
create or replace function app_bulletin_price() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.price is distinct from old.price and new.price is not null then
    new.prev_price := old.price;
    new.price_updated_at := now();
    insert into bulletin_price_history (model_id, price, source) values (new.id, new.price, new.source_url);
  end if;
  return new;
end $$;
create or replace function app_bulletin_price_new() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.price is not null then
    insert into bulletin_price_history (model_id, price, source) values (new.id, new.price, new.source_url);
  end if;
  return new;
end $$;
revoke execute on function app_bulletin_price() from anon, public, authenticated;
revoke execute on function app_bulletin_price_new() from anon, public, authenticated;
create trigger bulletin_models_price before update on bulletin_models for each row execute function app_bulletin_price();
create trigger bulletin_models_price_new after insert on bulletin_models for each row execute function app_bulletin_price_new();
create or replace function app_bulletin_stamp() returns trigger
language plpgsql as $$ begin if new.price is not null then new.price_updated_at := coalesce(new.price_updated_at, now()); end if; return new; end $$;
create trigger bulletin_models_stamp before insert on bulletin_models for each row execute function app_bulletin_stamp();

-- اعتماد تحديث سعر
create or replace function approve_bulletin_price(p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r bulletin_pending;
begin
  if not app_is_platform_admin() then raise exception 'غير مسموح'; end if;
  select * into r from bulletin_pending where id = p_id and status = 'pending' for update;
  if not found then return; end if;
  if p_approve then
    insert into bulletin_models (brand_id, model, trim, model_year, price, source_url)
    values (r.brand_id, r.model, r.trim, r.model_year, r.price, r.source_url)
    on conflict (brand_id, model, trim, model_year) do update set price = excluded.price, source_url = excluded.source_url, active = true;
  end if;
  update bulletin_pending set status = case when p_approve then 'approved' else 'rejected' end where id = p_id;
end $$;
revoke execute on function approve_bulletin_price(uuid, boolean) from anon, public;
grant execute on function approve_bulletin_price(uuid, boolean) to authenticated;

-- القراءة لأي مستخدم مسجل، والكتابة لصاحب المنصة بس
do $$
declare tb text;
begin
  foreach tb in array array['bulletin_brands','bulletin_models','bulletin_price_history','bulletin_branches','bulletin_news','bulletin_pending'] loop
    execute format('alter table %I enable row level security', tb);
    execute format('create policy %I on %I for all to authenticated using (app_is_platform_admin()) with check (app_is_platform_admin())', tb || '_admin', tb);
  end loop;
end $$;
create policy bulletin_brands_read on bulletin_brands for select to authenticated using (active);
create policy bulletin_models_read on bulletin_models for select to authenticated using (active);
create policy bulletin_history_read on bulletin_price_history for select to authenticated using (true);
create policy bulletin_branches_read on bulletin_branches for select to authenticated using (true);
create policy bulletin_news_read on bulletin_news for select to authenticated using (status = 'published');

-- الماركات الموجودة في السوق المصري (من غير أسعار: الأسعار بتتجاب وتتراجع قبل النشر)
insert into bulletin_brands (name_ar, name_en, sort) values
  ('تويوتا','Toyota',1),('هيونداي','Hyundai',2),('كيا','Kia',3),('نيسان','Nissan',4),('شيري','Chery',5),('إم جي','MG',6),
  ('شانجان','Changan',7),('جيلي','Geely',8),('بي واي دي','BYD',9),('شيفروليه','Chevrolet',10),('ميتسوبيشي','Mitsubishi',11),
  ('رينو','Renault',12),('بيجو','Peugeot',13),('سيتروين','Citroen',14),('سكودا','Skoda',15),('فولكس فاجن','Volkswagen',16),
  ('سوزوكي','Suzuki',17),('هافال','Haval',18),('جيتور','Jetour',19),('بايك','BAIC',20),('جاك','JAC',21),('اكس بينج','XPeng',22),
  ('مرسيدس بنز','Mercedes-Benz',23),('بي إم دبليو','BMW',24),('أودي','Audi',25),('جيب','Jeep',26),('فورد','Ford',27),('أوبل','Opel',28),
  ('بروتون','Proton',29),('إكسيد','Exeed',30),('ليب موتور','Leapmotor',31),('فوتون','Foton',32);
