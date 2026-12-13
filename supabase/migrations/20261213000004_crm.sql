-- =====================================================================
-- إدارة العملاء: العملاء المحتملين، المتابعات، طلبات العربيات
-- =====================================================================
create type lead_stage    as enum ('new','contacted','visit','test_drive','negotiation','won','lost');
create type lead_source   as enum ('facebook','instagram','whatsapp','walk_in','phone','referral','website','other');
create type activity_kind as enum ('call','whatsapp','visit','test_drive','offer','note');

create table leads (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references tenants(id) on delete cascade,
  name           text not null,
  phone          text,
  source         lead_source not null default 'other',
  stage          lead_stage not null default 'new',
  party_id       uuid,                 -- بعد ما يتحول لعميل
  car_id         uuid,                 -- العربية اللي سأل عليها
  interest       text,                 -- عايز إيه بكلامه
  budget         numeric(14,2),
  assigned_to    uuid references auth.users(id),
  next_follow_up date,
  lost_reason    text,
  notes          text,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, party_id) references parties(tenant_id, id),
  foreign key (tenant_id, car_id)   references cars(tenant_id, id)
);
create index leads_stage_idx    on leads (tenant_id, stage);
create index leads_followup_idx on leads (tenant_id, next_follow_up) where stage not in ('won','lost');

create table lead_activities (
  id         bigint generated always as identity primary key,
  tenant_id  uuid not null,
  lead_id    uuid not null,
  kind       activity_kind not null,
  notes      text,
  at         timestamptz not null default now(),
  created_by uuid default auth.uid(),
  foreign key (tenant_id, lead_id) references leads(tenant_id, id) on delete cascade
);
create index lead_activities_lead_idx on lead_activities (lead_id, at desc);

create table car_requests (                              -- عميل عايز عربية مش موجودة
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  lead_id    uuid,
  party_id   uuid,
  make       text not null,
  model      text,
  year_min   int,
  year_max   int,
  budget_max numeric(14,2),
  condition  car_condition,
  status     text not null default 'open' check (status in ('open','fulfilled','closed')),
  notes      text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id)  references leads(tenant_id, id) on delete cascade,
  foreign key (tenant_id, party_id) references parties(tenant_id, id),
  check (lead_id is not null or party_id is not null)
);

create or replace function app_touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke execute on function app_touch_updated_at() from anon, public, authenticated;

create trigger leads_touch before update on leads for each row execute function app_touch_updated_at();
create trigger leads_audit after insert or update or delete on leads for each row execute function app_audit();

-- العربيات المتاحة اللي بتطابق طلبات العملاء المفتوحة
create view request_matches with (security_invoker = true) as
select r.tenant_id, r.id as request_id, c.id as car_id,
       c.make, c.model, c.model_year, c.asking_price, c.condition
  from car_requests r
  join cars c on c.tenant_id = r.tenant_id
 where r.status = 'open'
   and c.status in ('available','in_maintenance')
   and c.make ilike r.make
   and (r.model is null or c.model ilike '%' || r.model || '%')
   and (r.year_min is null or c.model_year >= r.year_min)
   and (r.year_max is null or c.model_year <= r.year_max)
   and (r.budget_max is null or c.asking_price is null or c.asking_price <= r.budget_max)
   and (r.condition is null or c.condition = r.condition);

alter table leads           enable row level security;
alter table lead_activities enable row level security;
alter table car_requests    enable row level security;

do $$
declare t text;
begin
  foreach t in array array['leads','lead_activities','car_requests'] loop
    execute format('create policy %I_read on %I for select to authenticated using (app_is_member(tenant_id))', t, t);
    execute format($f$create policy %I_write on %I for all to authenticated
      using (app_has_role(tenant_id, array['owner','manager','accountant','sales']::member_role[]))
      with check (app_has_role(tenant_id, array['owner','manager','accountant','sales']::member_role[]))$f$, t, t);
  end loop;
end $$;
