-- =====================================================================
-- استيراد سيارات حسب الطلب: طلب العميل من أول الاتفاق لحد التسليم
-- (الفلوس نفسها بتتسجل بسندات قبض وصرف عادية، والعربية لما توصل بتدخل المخزون بالشراء العادي)
-- =====================================================================

create table import_orders (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references tenants(id) on delete cascade,
  order_no          int not null,
  customer_party_id uuid,
  lead_id           uuid,
  supplier_party_id uuid,
  make              text not null,
  model             text not null,
  trim              text,
  model_year        int,
  color             text,
  specs             text,
  origin_country    text,
  status            text not null default 'requested'
                    check (status in ('requested','ordered','shipped','at_port','customs','arrived','delivered','cancelled')),
  sale_price        numeric(14,2),           -- السعر المتفق عليه مع العميل
  deposit_agreed    numeric(14,2),           -- العربون المتفق عليه
  currency          text not null default 'USD',
  purchase_price_fc numeric(14,2),           -- سعر الشراء بالعملة الأجنبية
  fx_rate           numeric(12,4),
  shipping_cost     numeric(14,2),
  customs_cost      numeric(14,2),
  clearance_cost    numeric(14,2),
  other_costs       numeric(14,2),
  expected_arrival  date,
  shipment_ref      text,                    -- رقم البوليصة أو الشحنة
  car_id            uuid,                    -- العربية بعد ما تدخل المخزون
  notes             text,
  created_by        uuid default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, order_no),
  foreign key (tenant_id, customer_party_id) references parties(tenant_id, id),
  foreign key (tenant_id, supplier_party_id) references parties(tenant_id, id),
  foreign key (tenant_id, lead_id) references leads(tenant_id, id) on delete set null (lead_id),
  foreign key (tenant_id, car_id) references cars(tenant_id, id)
);

create table import_order_events (
  id         bigint generated always as identity primary key,
  tenant_id  uuid not null,
  order_id   uuid not null,
  status     text not null,
  notes      text,
  at         timestamptz not null default now(),
  created_by uuid default auth.uid(),
  foreign key (tenant_id, order_id) references import_orders(tenant_id, id) on delete cascade
);

-- رقم مسلسل لكل معرض، وسجل لكل تغيير حالة
create or replace function app_import_order_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('import_orders' || new.tenant_id::text));
    select coalesce(max(order_no), 0) + 1 into new.order_no from import_orders where tenant_id = new.tenant_id;
  end if;
  new.updated_at := now();
  return new;
end $$;
create or replace function app_import_order_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into import_order_events (tenant_id, order_id, status) values (new.tenant_id, new.id, new.status);
  end if;
  return new;
end $$;
revoke execute on function app_import_order_before() from anon, public, authenticated;
revoke execute on function app_import_order_after() from anon, public, authenticated;
create trigger import_orders_before before insert or update on import_orders for each row execute function app_import_order_before();
create trigger import_orders_after after insert or update on import_orders for each row execute function app_import_order_after();
create trigger import_orders_audit after insert or update or delete on import_orders for each row execute function app_audit();

alter table import_orders enable row level security;
alter table import_order_events enable row level security;
create policy import_orders_read on import_orders for select to authenticated using (app_can(tenant_id, 'cars', 'view'));
create policy import_orders_insert on import_orders for insert to authenticated with check (app_can(tenant_id, 'cars', 'create'));
create policy import_orders_update on import_orders for update to authenticated
  using (app_can(tenant_id, 'cars', 'edit')) with check (app_can(tenant_id, 'cars', 'edit'));
create policy import_orders_delete on import_orders for delete to authenticated using (app_can(tenant_id, 'cars', 'delete'));
create policy import_events_read on import_order_events for select to authenticated using (app_can(tenant_id, 'cars', 'view'));
create policy import_events_insert on import_order_events for insert to authenticated with check (app_can(tenant_id, 'cars', 'edit'));
