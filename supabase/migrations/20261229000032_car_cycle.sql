-- 32: دورة العربية: الفحص والتجهيز، النقل بين الفروع، ومحضر التسليم.

-- ===== الفحص =====
create table public.car_inspections (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null,
  car_id       uuid not null,
  inspected_on date not null default current_date,
  mileage_km   int check (mileage_km >= 0),
  items        jsonb not null check (jsonb_typeof(items) = 'object' and length(items::text) <= 8000),
  notes        text check (length(notes) <= 2000),
  created_by   uuid not null default auth.uid(),
  created_at   timestamptz not null default now(),
  foreign key (tenant_id, car_id) references public.cars(tenant_id, id) on delete cascade
);
create index car_inspections_car_idx on public.car_inspections (tenant_id, car_id, created_at desc);

-- ===== مهام التجهيز =====
create table public.car_prep_tasks (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null,
  car_id     uuid not null,
  title      text not null check (length(title) between 1 and 200),
  assignee   uuid,
  due_date   date,
  est_cost   numeric(14,2) check (est_cost >= 0),
  status     text not null default 'todo' check (status in ('todo','doing','done')),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (tenant_id, car_id) references public.cars(tenant_id, id) on delete cascade
);
create index car_prep_tasks_idx on public.car_prep_tasks (tenant_id, status, due_date);

-- ===== محضر التسليم: واحد لكل بيعة =====
create table public.sale_deliveries (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  sale_id         uuid not null unique,
  delivered_on    date not null default current_date,
  mileage_km      int check (mileage_km >= 0),
  keys_count      int check (keys_count between 0 and 10),
  fuel            text check (fuel in ('empty','quarter','half','three_quarters','full')),
  items           jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and length(items::text) <= 2000),
  receiver_name   text not null check (length(receiver_name) between 1 and 200),
  receiver_id_no  text check (length(receiver_id_no) <= 40),
  notes           text check (length(notes) <= 2000),
  created_by      uuid not null default auth.uid(),
  created_at      timestamptz not null default now(),
  foreign key (tenant_id, sale_id) references public.sales(tenant_id, id) on delete cascade
);

-- ===== النقل بين الفروع. الكتابة من الدوال بس =====
create table public.car_transfers (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null,
  car_id       uuid not null,
  from_branch  uuid not null,
  to_branch    uuid not null,
  status       text not null default 'sent' check (status in ('sent','received','cancelled')),
  notes        text check (length(notes) <= 500),
  sent_by      uuid not null default auth.uid(),
  sent_at      timestamptz not null default now(),
  closed_by    uuid,
  closed_at    timestamptz,
  check (from_branch <> to_branch),
  foreign key (tenant_id, car_id)      references public.cars(tenant_id, id) on delete cascade,
  foreign key (tenant_id, from_branch) references public.branches(tenant_id, id),
  foreign key (tenant_id, to_branch)   references public.branches(tenant_id, id)
);
create unique index car_transfers_one_open on public.car_transfers (car_id) where status = 'sent';
create index car_transfers_idx on public.car_transfers (tenant_id, status, sent_at desc);

create or replace function public.transfer_send(p_car uuid, p_to uuid, p_notes text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare c cars; r uuid;
begin
  select * into c from cars where id = p_car for update;
  if c.id is null or not app_can(c.tenant_id, 'cars', 'edit') then raise exception 'مش مسموح لك بالعملية دي'; end if;
  if c.status in ('sold', 'returned_to_owner') then raise exception 'العربية مش في المخزون'; end if;
  if not exists (select 1 from branches where id = p_to and tenant_id = c.tenant_id and is_active) then raise exception 'اختار الفرع'; end if;
  if c.branch_id = p_to then raise exception 'العربية موجودة في الفرع ده بالفعل'; end if;
  if exists (select 1 from car_transfers where car_id = p_car and status = 'sent') then raise exception 'العربية دي في الطريق لفرع تاني'; end if;
  insert into car_transfers (tenant_id, car_id, from_branch, to_branch, notes) values (c.tenant_id, p_car, c.branch_id, p_to, p_notes) returning id into r;
  return r;
end $$;

create or replace function public.transfer_close(p_id uuid, p_received boolean) returns void
language plpgsql security definer set search_path = public as $$
declare x car_transfers;
begin
  select * into x from car_transfers where id = p_id for update;
  if x.id is null or not app_can(x.tenant_id, 'cars', 'edit') then raise exception 'مش مسموح لك بالعملية دي'; end if;
  if x.status <> 'sent' then raise exception 'النقل ده اتقفل قبل كده'; end if;
  update car_transfers set status = case when p_received then 'received' else 'cancelled' end, closed_by = auth.uid(), closed_at = now() where id = p_id;
  if p_received then
    perform set_config('app.transfer', 'on', true);
    update cars set branch_id = x.to_branch where id = x.car_id;
    perform set_config('app.transfer', 'off', true);
  end if;
end $$;

-- الفرع بيتغير بإذن نقل بس
create or replace function public.app_guard_car_branch() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.branch_id is distinct from old.branch_id and auth.uid() is not null and coalesce(current_setting('app.transfer', true), '') <> 'on' then
    raise exception 'الفرع بيتغير من شاشة النقل بين الفروع';
  end if;
  return new;
end $$;
create trigger cars_guard_branch before update of branch_id on public.cars for each row execute function public.app_guard_car_branch();

-- التسليم لبيعة مرحّلة بس
create or replace function public.app_guard_delivery() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from sales where id = new.sale_id and tenant_id = new.tenant_id and status = 'posted') then
    raise exception 'التسليم بيتسجل بعد ترحيل البيع';
  end if;
  return new;
end $$;
create trigger sale_deliveries_guard before insert or update on public.sale_deliveries for each row execute function public.app_guard_delivery();

-- ===== الصلاحيات =====
do $$ declare t text; begin
  foreach t in array array['car_inspections','car_prep_tasks','sale_deliveries','car_transfers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function app_audit()', t, t);
  end loop;
end $$;
create policy car_inspections_read on public.car_inspections for select to authenticated using (app_can(tenant_id, 'cars', 'view'));
create policy car_inspections_insert on public.car_inspections for insert to authenticated with check (app_can(tenant_id, 'cars', 'edit') and created_by = auth.uid());
create policy car_prep_read on public.car_prep_tasks for select to authenticated using (app_can(tenant_id, 'cars', 'view'));
create policy car_prep_insert on public.car_prep_tasks for insert to authenticated
  with check (app_can(tenant_id, 'cars', 'edit') and created_by = auth.uid() and (assignee is null or app_has_member(tenant_id, assignee)));
create policy car_prep_update on public.car_prep_tasks for update to authenticated
  using (app_can(tenant_id, 'cars', 'edit')) with check (app_can(tenant_id, 'cars', 'edit') and (assignee is null or app_has_member(tenant_id, assignee)));
create policy car_prep_delete on public.car_prep_tasks for delete to authenticated using (app_can(tenant_id, 'cars', 'edit'));
create policy sale_deliveries_read on public.sale_deliveries for select to authenticated using (app_can(tenant_id, 'sales', 'view'));
create policy sale_deliveries_insert on public.sale_deliveries for insert to authenticated with check (app_can(tenant_id, 'sales', 'create') and created_by = auth.uid());
create policy sale_deliveries_update on public.sale_deliveries for update to authenticated
  using (app_can(tenant_id, 'sales', 'create')) with check (app_can(tenant_id, 'sales', 'create'));
create policy car_transfers_read on public.car_transfers for select to authenticated using (app_can(tenant_id, 'cars', 'view'));
revoke insert, update, delete, truncate on public.car_transfers from authenticated;

revoke execute on function public.transfer_send(uuid,uuid,text), public.transfer_close(uuid,boolean) from public, anon;
grant execute on function public.transfer_send(uuid,uuid,text), public.transfer_close(uuid,boolean) to authenticated;
revoke execute on function public.app_guard_car_branch(), public.app_guard_delivery() from public, anon, authenticated;
notify pgrst, 'reload schema';
