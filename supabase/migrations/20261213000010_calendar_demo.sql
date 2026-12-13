-- =====================================================================
-- التقويم (المواعيد) وطلبات العرض التجريبي من الموقع التعريفي
-- =====================================================================

create table appointments (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  branch_id   uuid,
  kind        text not null default 'viewing'
              check (kind in ('viewing','test_drive','delivery','follow_up','meeting','inspection','other')),
  title       text not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  lead_id     uuid,
  party_id    uuid,
  car_id      uuid,
  assigned_to uuid references auth.users(id),
  status      text not null default 'scheduled' check (status in ('scheduled','done','cancelled','no_show')),
  notes       text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id) references branches(tenant_id, id),
  foreign key (tenant_id, lead_id)   references leads(tenant_id, id) on delete set null (lead_id),
  foreign key (tenant_id, party_id)  references parties(tenant_id, id),
  foreign key (tenant_id, car_id)    references cars(tenant_id, id)
);
create index appointments_time_idx on appointments (tenant_id, starts_at);

-- مفيش حجزين لنفس العربية أو نفس الموظف في نفس الوقت
create or replace function app_check_appointment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'scheduled' then return new; end if;
  if new.car_id is not null and exists (
       select 1 from appointments a
        where a.tenant_id = new.tenant_id and a.car_id = new.car_id and a.id <> new.id
          and a.status = 'scheduled' and a.starts_at < new.ends_at and a.ends_at > new.starts_at) then
    raise exception 'العربية عندها ميعاد تاني في نفس الوقت';
  end if;
  if new.assigned_to is not null and exists (
       select 1 from appointments a
        where a.tenant_id = new.tenant_id and a.assigned_to = new.assigned_to and a.id <> new.id
          and a.status = 'scheduled' and a.starts_at < new.ends_at and a.ends_at > new.starts_at) then
    raise exception 'الموظف المسؤول عنده ميعاد تاني في نفس الوقت';
  end if;
  return new;
end $$;
revoke execute on function app_check_appointment() from anon, public, authenticated;
create trigger appointments_check before insert or update on appointments
  for each row execute function app_check_appointment();
create trigger appointments_audit after insert or update or delete on appointments
  for each row execute function app_audit();

alter table appointments enable row level security;
create policy appointments_read   on appointments for select to authenticated using (app_can(tenant_id, 'calendar', 'view'));
create policy appointments_insert on appointments for insert to authenticated with check (app_can(tenant_id, 'calendar', 'create'));
create policy appointments_update on appointments for update to authenticated
  using (app_can(tenant_id, 'calendar', 'edit')) with check (app_can(tenant_id, 'calendar', 'edit'));
create policy appointments_delete on appointments for delete to authenticated using (app_can(tenant_id, 'calendar', 'delete'));

-- صلاحيات التقويم للأدوار الحالية
update roles set permissions = permissions || '{"calendar":["view","create","edit","delete"]}'
 where key in ('general_manager','branch_manager','sales_manager');
update roles set permissions = permissions || '{"calendar":["view","create","edit"]}'
 where key in ('sales','receptionist','inspection');
update roles set permissions = permissions || '{"calendar":["view"]}'
 where key in ('accountant','inventory_manager','purchasing','marketing');

create or replace function app_after_roles_seed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.key = 'general_manager' and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view","create","edit","delete","post"]}';
  elsif new.key = 'accountant' and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view","create","edit","post"]}';
  elsif new.key in ('branch_manager','sales_manager') and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view"]}';
  end if;
  if new.key = 'sales' and not (new.permissions ? 'payments') then
    new.permissions := new.permissions || '{"payments":["create"]}';
  end if;
  if not (new.permissions ? 'calendar') then
    new.permissions := new.permissions || case
      when new.key in ('general_manager','branch_manager','sales_manager') then '{"calendar":["view","create","edit","delete"]}'::jsonb
      when new.key in ('sales','receptionist','inspection') then '{"calendar":["view","create","edit"]}'::jsonb
      when new.key in ('accountant','inventory_manager','purchasing','marketing') then '{"calendar":["view"]}'::jsonb
      else '{}'::jsonb end;
  end if;
  return new;
end $$;

-- طلبات العرض التجريبي من الموقع (بتتبعت من غير تسجيل دخول)
create table demo_requests (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(name) between 2 and 100),
  showroom_name text check (length(showroom_name) <= 120),
  phone         text not null check (length(phone) between 6 and 30),
  email         text check (length(email) <= 200),
  city          text check (length(city) <= 80),
  cars_count    text check (length(cars_count) <= 30),
  message       text check (length(message) <= 2000),
  status        text not null default 'new' check (status in ('new','contacted','closed')),
  created_at    timestamptz not null default now()
);
alter table demo_requests enable row level security;
create policy demo_requests_insert on demo_requests for insert to anon, authenticated with check (status = 'new');
create policy demo_requests_admin_read on demo_requests for select to authenticated using (app_is_platform_admin());
create policy demo_requests_admin_update on demo_requests for update to authenticated
  using (app_is_platform_admin()) with check (app_is_platform_admin());
grant insert on demo_requests to anon;

-- أسماء الموظفين النشطين لاختيار المسؤول عن الميعاد
create or replace function calendar_staff(p_tenant uuid)
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(nullif(p.full_name, ''), 'موظف')
    from memberships m left join profiles p on p.id = m.user_id
   where m.tenant_id = p_tenant and m.status = 'active' and app_can(p_tenant, 'calendar', 'view')
   order by 2;
$$;
revoke execute on function calendar_staff(uuid) from anon, public;
grant execute on function calendar_staff(uuid) to authenticated;
