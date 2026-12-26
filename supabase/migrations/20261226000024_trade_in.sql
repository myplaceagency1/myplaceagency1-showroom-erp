-- 24: البدل. عربية العميل بتتسجل على مسودة البيع، ووقت الترحيل بتدخل المخزون بقيمتها وتتخصم من حساب العميل في نفس القيد.
-- لو قيمتها أكبر من المطلوب، الفرق بيظهر رصيد للعميل في كشف حسابه.

create table if not exists public.sale_trade_ins (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null,
  sale_id    uuid not null unique,
  make       text not null check (length(make) between 1 and 80),
  model      text not null check (length(model) between 1 and 80),
  model_year int check (model_year between 1950 and 2100),
  vin        text not null check (length(vin) between 5 and 30),
  plate_no   text,
  color      text,
  mileage_km int check (mileage_km >= 0),
  value      numeric(14,2) not null check (value > 0),
  notes      text check (length(notes) <= 1000),
  car_id     uuid,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, sale_id) references public.sales(tenant_id, id) on delete cascade,
  foreign key (tenant_id, car_id) references public.cars(tenant_id, id)
);

create or replace function public.app_guard_trade_in() returns trigger
language plpgsql security definer set search_path = public as $$
declare s uuid := case when tg_op = 'DELETE' then old.sale_id else new.sale_id end; st doc_status;
begin
  if coalesce(current_setting('app.posting', true), '') = 'on' then return case when tg_op = 'DELETE' then old else new end; end if;
  select status into st from sales where id = s;
  if st <> 'draft' then raise exception 'البدل بيتعدل والبيع مسودة بس'; end if;
  if tg_op <> 'DELETE' and new.car_id is not null then raise exception 'غير مسموح'; end if;
  if tg_op = 'UPDATE' and (new.tenant_id, new.sale_id) is distinct from (old.tenant_id, old.sale_id) then raise exception 'غير مسموح'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function public.app_guard_trade_in() from public, anon, authenticated;
create trigger sale_trade_ins_guard before insert or update or delete on public.sale_trade_ins for each row execute function public.app_guard_trade_in();
create trigger sale_trade_ins_audit after insert or update or delete on public.sale_trade_ins for each row execute function app_audit();

alter table public.sale_trade_ins enable row level security;
revoke all on public.sale_trade_ins from anon;
create policy sale_trade_ins_read on public.sale_trade_ins for select to authenticated using (app_can(tenant_id, 'sales', 'view'));
create policy sale_trade_ins_insert on public.sale_trade_ins for insert to authenticated with check (app_can(tenant_id, 'sales', 'create'));
create policy sale_trade_ins_update on public.sale_trade_ins for update to authenticated
  using (app_can(tenant_id, 'sales', 'edit')) with check (app_can(tenant_id, 'sales', 'edit'));
create policy sale_trade_ins_delete on public.sale_trade_ins for delete to authenticated using (app_can(tenant_id, 'sales', 'delete'));
create policy mfa_required on public.sale_trade_ins as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());

CREATE OR REPLACE FUNCTION public.post_sale(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sales; c cars; e uuid; t uuid; cost numeric; margin numeric; ti sale_trade_ins; tc uuid;
begin
  select * into s from sales where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  t := s.tenant_id;
  if not app_can(t, 'sales', 'post') then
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

  select * into ti from sale_trade_ins where sale_id = s.id;
  if found then
    if exists (select 1 from cars where tenant_id = t and upper(vin) = upper(ti.vin) and status not in ('sold','returned_to_owner')) then
      raise exception 'عربية البدل (نفس الشاسيه) موجودة في المخزون';
    end if;
    insert into cars (tenant_id, branch_id, make, model, model_year, condition, vin, plate_no, color, mileage_km, ownership, status, acquired_at)
    values (t, s.branch_id, ti.make, ti.model, ti.model_year, 'used', upper(ti.vin), ti.plate_no, ti.color, ti.mileage_km, 'owned', 'available', s.sale_date)
    returning id into tc;
    perform app_line(t, e, app_acc(t, 'inventory'),    ti.value, null, tc, 'عربية بدل');
    perform app_line(t, e, app_acc(t, 'receivables'), -ti.value, s.customer_party_id, c.id, 'قيمة عربية البدل');
    insert into car_purchases (tenant_id, car_id, seller_party_id, price, purchase_date, status, journal_entry_id)
    values (t, tc, s.customer_party_id, ti.value, s.sale_date, 'posted', e);
    update sale_trade_ins set car_id = tc where id = ti.id;
  end if;

  update sales set status = 'posted', journal_entry_id = e where id = s.id;
  update cars  set status = 'sold' where id = c.id;
  update reservations set status = 'converted', sale_id = s.id
   where car_id = c.id and status = 'active';
  return e;
end $function$;

CREATE OR REPLACE FUNCTION public.cancel_sale(p_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sales; j journal_entries; e uuid; tc cars;
begin
  select * into s from sales where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_can(s.tenant_id, 'sales', 'post') then raise exception 'غير مسموح'; end if;
  if s.status <> 'posted' then raise exception 'البيع مش مرحّل'; end if;
  select * into j from journal_entries where id = s.journal_entry_id;

  select c.* into tc from sale_trade_ins ti join cars c on c.id = ti.car_id where ti.sale_id = s.id for update of c;
  if found and (tc.status <> 'available'
      or exists (select 1 from journal_lines l where l.car_id = tc.id and l.entry_id <> j.id)
      or exists (select 1 from car_expenses x where x.car_id = tc.id and x.status <> 'cancelled')) then
    raise exception 'مينفعش تلغي البيع: عربية البدل عليها حركة (بيع أو حجز أو مصاريف)';
  end if;

  insert into journal_entries (tenant_id, entry_date, description, source_type, source_id, reverses_entry_id)
  values (j.tenant_id, current_date, 'عكس قيد رقم ' || j.entry_no || ': ' || p_reason, 'reversal', j.source_id, j.id)
  returning id into e;
  insert into journal_lines (tenant_id, entry_id, account_id, debit, credit, party_id, car_id, memo)
  select tenant_id, e, account_id, credit, debit, party_id, car_id, 'عكس'
    from journal_lines where entry_id = j.id;

  perform set_config('app.posting', 'on', true);
  update sales set status = 'cancelled' where id = s.id;
  update cars  set status = 'available' where id = s.car_id;
  if tc.id is not null then
    update car_purchases set status = 'cancelled' where car_id = tc.id and journal_entry_id = j.id;
    update cars set status = 'returned_to_owner' where id = tc.id;
  end if;
  return e;
end $function$;
notify pgrst, 'reload schema';
