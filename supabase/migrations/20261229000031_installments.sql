-- 31: الأقساط الداخلية. المدفوع مش متخزن: بيتحسب من المقبوضات المرحّلة والشيكات المحصّلة على البيع، الأقدم فالأقدم.

-- ===== الحسابات =====
create or replace function public.app_ensure_installment_accounts(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform app_add_account(t, '2400', 'إيرادات تقسيط مؤجلة', 'liability', 'deferred_installment_income');
  perform app_add_account(t, '4400', 'إيرادات التقسيط', 'revenue', 'installment_income');
end $$;
revoke execute on function public.app_ensure_installment_accounts(uuid) from public, anon, authenticated;

create or replace function public.app_after_tenant_accounts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.system_key = 'general_expenses' then
    perform app_ensure_accounts(new.tenant_id);
    perform app_ensure_close_accounts(new.tenant_id);
    perform app_ensure_installment_accounts(new.tenant_id);
  end if;
  return null;
end $$;
select app_ensure_installment_accounts(id) from tenants;

alter table public.journal_entries drop constraint journal_entries_source_type_check;
alter table public.journal_entries add constraint journal_entries_source_type_check check (source_type in
  ('purchase','car_expense','sale','payment','settlement','opening','manual','reversal','closing','depreciation','asset','installment'));

-- ===== الجداول: قراءة بس للمستخدمين، والكتابة من الدوال =====
create table public.installment_plans (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null,
  sale_id               uuid not null unique,
  method                text not null check (method in ('flat','agreed')),
  annual_rate           numeric(6,2) check (annual_rate between 0 and 200),
  interval_months       int not null check (interval_months in (1,2,3,6,12)),
  down_payment          numeric(14,2) not null check (down_payment >= 0),
  principal             numeric(14,2) not null check (principal > 0),
  markup                numeric(14,2) not null check (markup >= 0),
  recognized            numeric(14,2) not null default 0,
  guarantor_name        text check (length(guarantor_name) <= 120),
  guarantor_phone       text check (length(guarantor_phone) <= 30),
  guarantor_national_id text check (length(guarantor_national_id) <= 30),
  guarantor_address     text check (length(guarantor_address) <= 300),
  created_by            uuid default auth.uid(),
  created_at            timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, sale_id) references public.sales(tenant_id, id) on delete cascade
);
create table public.installments (
  id        uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  plan_id   uuid not null,
  seq       int not null check (seq >= 0),            -- 0 = المقدم
  due_date  date not null,
  amount    numeric(14,2) not null check (amount > 0),
  markup    numeric(14,2) not null default 0 check (markup >= 0 and markup <= amount),
  unique (plan_id, seq),
  foreign key (tenant_id, plan_id) references public.installment_plans(tenant_id, id) on delete cascade
);
create index installments_due_idx on public.installments (tenant_id, due_date);
create table public.installment_changes (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null,
  plan_id    uuid not null,
  delta      numeric(14,2) not null,
  reason     text not null check (length(trim(reason)) between 1 and 500),
  old_rows   jsonb not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (tenant_id, plan_id) references public.installment_plans(tenant_id, id) on delete cascade
);
create index installment_changes_plan_idx on public.installment_changes (plan_id);

do $$ declare x text; begin
  foreach x in array array['installment_plans','installments','installment_changes'] loop
    execute format('alter table public.%I enable row level security', x);
    execute format('revoke all on public.%I from anon, authenticated', x);
    execute format('grant select on public.%I to authenticated', x);
    execute format('create policy %I on public.%I for select to authenticated using (app_can(tenant_id, ''sales'', ''view'') or app_can(tenant_id, ''payments'', ''view''))', x || '_read', x);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', x);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function app_audit()', x || '_audit', x);
  end loop;
end $$;

alter table public.cheques add column sale_id uuid, add column installment_id uuid references public.installments(id) on delete set null,
  add foreign key (tenant_id, sale_id) references public.sales(tenant_id, id);
create index cheques_sale_idx on public.cheques (sale_id) where sale_id is not null;
create index if not exists payments_sale_idx on public.payments (sale_id) where sale_id is not null;

-- ===== حساب المدفوع =====
create or replace function public.app_installment_collected(p_sale uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((
    select sum(case when p.direction = 'in' then p.amount else -p.amount end)
      from sales s join payments p on p.tenant_id = s.tenant_id and p.party_id = s.customer_party_id
     where s.id = p_sale and p.status = 'posted' and p.against = 'receivables'
       and (p.sale_id = s.id or p.reservation_id in (select r.id from reservations r where r.sale_id = s.id))
       and not exists (select 1 from journal_entries j where j.reverses_entry_id = p.journal_entry_id)), 0)
  + coalesce((select sum(q.amount) from cheques q where q.sale_id = p_sale and q.direction = 'in' and q.status = 'cleared'), 0);
$$;

create or replace function public.app_installment_paid(p_plan uuid)
returns table (id uuid, seq int, due_date date, amount numeric, markup numeric, paid numeric)
language sql stable security definer set search_path = public as $$
  select i.id, i.seq, i.due_date, i.amount, i.markup,
         least(i.amount, greatest(0, c.v - (sum(i.amount) over (order by i.seq) - i.amount)))
    from installments i
    join installment_plans p on p.id = i.plan_id
    cross join lateral (select app_installment_collected(p.sale_id) v) c
   where i.plan_id = p_plan;
$$;

create or replace function public.installment_rows(p_tenant uuid, p_sale uuid default null)
returns table (installment_id uuid, sale_id uuid, seq int, due_date date, amount numeric, paid numeric, remaining numeric,
               customer_id uuid, customer_name text, customer_phone text, car text, cheque text)
language sql stable security definer set search_path = public as $$
  select x.id, s.id, x.seq, x.due_date, x.amount, x.paid, x.amount - x.paid, c.id, c.name, c.phone,
         concat_ws(' ', k.make, k.model, k.model_year::text),
         (select string_agg(q.cheque_no, '، ' order by q.due_date) from cheques q where q.installment_id = x.id and q.status = 'pending')
    from installment_plans p
    join sales s on s.id = p.sale_id
    join parties c on c.id = s.customer_party_id
    join cars k on k.id = s.car_id
    cross join lateral app_installment_paid(p.id) x
   where p.tenant_id = p_tenant
     and (app_can(p_tenant, 'sales', 'view') or app_can(p_tenant, 'payments', 'view') or auth.role() = 'service_role')
     and case when p_sale is null then s.status = 'posted' else s.id = p_sale end
   order by x.due_date, s.id, x.seq;
$$;

-- ===== إيراد التقسيط: بيتحوّل من المؤجل بنسبة اللي اتحصّل، والفرق بس هو اللي بيتقيّد =====
create or replace function public.app_sync_installments(p_plan uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare p installment_plans; target numeric; e uuid;
begin
  select * into p from installment_plans where id = p_plan for update;
  if not found or not exists (select 1 from sales where id = p.sale_id and status = 'posted') then return; end if;
  select coalesce(sum(round(x.markup * x.paid / x.amount, 2)), 0) into target from app_installment_paid(p.id) x;
  if target = p.recognized then return; end if;
  e := app_new_entry(p.tenant_id, p_date, 'إيراد تقسيط محصّل', 'installment', p.id);
  perform app_line(p.tenant_id, e, app_acc(p.tenant_id, 'deferred_installment_income'), target - p.recognized);
  perform app_line(p.tenant_id, e, app_acc(p.tenant_id, 'installment_income'), p.recognized - target);
  update installment_plans set recognized = target where id = p.id;
end $$;

-- إلغاء البيع: عكس صافي كل قيود الخطة (الإيراد المحصّل وفروق إعادة الجدولة)
create or replace function public.app_unwind_installments(p_sale uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p installment_plans; e uuid; r record;
begin
  select * into p from installment_plans where sale_id = p_sale for update;
  if not found then return; end if;
  for r in select l.account_id, l.party_id, l.car_id, sum(l.debit - l.credit) v
             from journal_lines l join journal_entries j on j.id = l.entry_id
            where j.tenant_id = p.tenant_id and j.source_type = 'installment' and j.source_id = p.id
            group by 1, 2, 3 having sum(l.debit - l.credit) <> 0 loop
    if e is null then e := app_new_entry(p.tenant_id, current_date, 'إلغاء قيود التقسيط', 'installment', p.id); end if;
    perform app_line(p.tenant_id, e, r.account_id, -r.v, r.party_id, r.car_id, 'عكس');
  end loop;
  update installment_plans set recognized = 0 where id = p.id;
end $$;

create or replace function public.app_after_payment_installment() returns trigger
language plpgsql security definer set search_path = public as $$
declare pl uuid;
begin
  if new.status = 'posted' and old.status <> 'posted' then
    select id into pl from installment_plans
     where sale_id = coalesce(new.sale_id, (select sale_id from reservations where id = new.reservation_id));
    if pl is not null then perform app_sync_installments(pl, new.payment_date); end if;
  end if;
  return null;
end $$;
create trigger payments_installment after update of status on public.payments for each row execute function public.app_after_payment_installment();

create or replace function public.app_after_cheque_installment() returns trigger
language plpgsql security definer set search_path = public as $$
declare pl uuid;
begin
  if new.sale_id is not null and new.status is distinct from old.status then
    select id into pl from installment_plans where sale_id = new.sale_id;
    if pl is not null then
      perform app_sync_installments(pl, coalesce((select entry_date from journal_entries where id = new.settle_entry_id), current_date));
    end if;
  end if;
  return null;
end $$;
create trigger cheques_installment after update of status on public.cheques for each row execute function public.app_after_cheque_installment();

create or replace function public.app_after_reversal_installment() returns trigger
language plpgsql security definer set search_path = public as $$
declare pl uuid;
begin
  select ip.id into pl from payments p
    join installment_plans ip on ip.sale_id = coalesce(p.sale_id, (select sale_id from reservations where id = p.reservation_id))
   where p.tenant_id = new.tenant_id and p.journal_entry_id = new.reverses_entry_id;
  if pl is not null then perform app_sync_installments(pl, new.entry_date); end if;
  return null;
end $$;
create trigger journal_entries_installment after insert on public.journal_entries for each row
  when (new.reverses_entry_id is not null) execute function public.app_after_reversal_installment();

-- ===== حفظ الجدول على مسودة البيع =====
-- p: method, rate | agreed_total, interval, down, rows:[{due,amount}], guarantor_*
create or replace function public.save_installment_plan(p_sale uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare s sales; trade numeric; down numeric := round(coalesce((p->>'down')::numeric, 0), 2); prin numeric; mk numeric; n int; iv int := (p->>'interval')::int;
        tot numeric; pl uuid; r record; left_mk numeric; m numeric; prev date;
begin
  select * into s from sales where id = p_sale for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_can(s.tenant_id, 'sales', 'create') then raise exception 'غير مسموح'; end if;
  if s.status <> 'draft' or s.sale_type <> 'installment' then raise exception 'جدول الأقساط بيتسجل على مسودة بيع بالتقسيط بس'; end if;
  select coalesce(sum(value), 0) into trade from sale_trade_ins where sale_id = s.id;
  prin := s.sale_price - trade - down;
  if down < 0 or prin <= 0 then raise exception 'المقدم والبدل لازم يكونوا أقل من سعر البيع'; end if;
  n := jsonb_array_length(coalesce(p->'rows', '[]'));
  if n not between 1 and 120 then raise exception 'عدد الأقساط من 1 لحد 120'; end if;
  if p->>'method' = 'flat' then
    mk := round(prin * (p->>'rate')::numeric / 100 * n * iv / 12, 2);
  else
    mk := round((p->>'agreed_total')::numeric, 2) - s.sale_price;
  end if;
  if mk is null or mk < 0 then raise exception 'سعر التقسيط لازم ما يقلش عن سعر البيع'; end if;
  tot := prin + mk;
  if (select sum(round((x->>'amount')::numeric, 2)) from jsonb_array_elements(p->'rows') x) is distinct from tot then
    raise exception 'مجموع الأقساط مش مطابق للمبلغ المطلوب';
  end if;

  delete from installment_plans where sale_id = s.id;
  insert into installment_plans (tenant_id, sale_id, method, annual_rate, interval_months, down_payment, principal, markup,
                                 guarantor_name, guarantor_phone, guarantor_national_id, guarantor_address)
  values (s.tenant_id, s.id, p->>'method', case when p->>'method' = 'flat' then (p->>'rate')::numeric end, iv, down, prin, mk,
          nullif(trim(p->>'guarantor_name'), ''), nullif(trim(p->>'guarantor_phone'), ''), nullif(trim(p->>'guarantor_national_id'), ''), nullif(trim(p->>'guarantor_address'), ''))
  returning id into pl;
  if down > 0 then insert into installments (tenant_id, plan_id, seq, due_date, amount) values (s.tenant_id, pl, 0, s.sale_date, down); end if;
  left_mk := mk; prev := s.sale_date;
  for r in select ord::int seq, (x->>'due')::date due, round((x->>'amount')::numeric, 2) amt from jsonb_array_elements(p->'rows') with ordinality q(x, ord) order by ord loop
    if r.due is null or r.due < prev then raise exception 'مواعيد الأقساط لازم تكون مترتبة وبعد تاريخ البيع'; end if;
    prev := r.due;
    m := case when r.seq = n then left_mk else least(left_mk, round(mk * r.amt / tot, 2)) end;
    left_mk := left_mk - m;
    insert into installments (tenant_id, plan_id, seq, due_date, amount, markup) values (s.tenant_id, pl, r.seq, r.due, r.amt, m);
  end loop;
  return pl;
end $$;

-- ===== إعادة الجدولة، والسداد المبكر = قسط واحد بخصم =====
create or replace function public.reschedule_installments(p_sale uuid, p_count int, p_first date, p_interval int, p_delta numeric, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare s sales; p installment_plans; old jsonb; x record; rem numeric := 0; rem_mk numeric := 0; keep_mk numeric; d numeric := round(coalesce(p_delta, 0), 2);
        base int := 0; e uuid; tot numeric; amt numeric; mk numeric; left_a numeric; left_m numeric; i int;
begin
  select * into s from sales where id = p_sale;
  if not found or not app_can(s.tenant_id, 'payments', 'post') then raise exception 'غير مسموح'; end if;
  if s.status <> 'posted' then raise exception 'البيع مش مرحّل'; end if;
  select * into p from installment_plans where sale_id = s.id for update;
  if not found then raise exception 'البيع ده مالوش جدول أقساط'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب التعديل'; end if;
  if p_count is null or p_count not between 1 and 120 then raise exception 'عدد الأقساط من 1 لحد 120'; end if;
  if p_interval is null or p_interval not in (1,2,3,6,12) then raise exception 'المدة بين الأقساط مش مظبوطة'; end if;
  if p_first is null or p_first < s.sale_date then raise exception 'مواعيد الأقساط لازم تكون مترتبة وبعد تاريخ البيع'; end if;
  if exists (select 1 from cheques where sale_id = s.id and status = 'pending') then
    raise exception 'فيه شيكات أقساط تحت التحصيل، حصّلها أو الغيها الأول';
  end if;

  select jsonb_agg(jsonb_build_object('seq', y.seq, 'due', y.due_date, 'amount', y.amount, 'paid', y.paid) order by y.seq) into old from app_installment_paid(p.id) y;
  for x in select * from app_installment_paid(p.id) loop
    if x.paid >= x.amount then
      base := greatest(base, x.seq);
    elsif x.paid > 0 then                                    -- المدفوع جزئيًا بيتقفل على اللي اتدفع والباقي بيتجدول
      keep_mk := round(x.markup * x.paid / x.amount, 2);
      update installments set amount = x.paid, markup = keep_mk where id = x.id;
      rem := rem + x.amount - x.paid; rem_mk := rem_mk + x.markup - keep_mk;
      base := greatest(base, x.seq);
    else
      delete from installments where id = x.id;
      rem := rem + x.amount; rem_mk := rem_mk + x.markup;
    end if;
  end loop;
  if rem = 0 then raise exception 'كل الأقساط مدفوعة'; end if;
  if d < -rem_mk then raise exception 'أقصى خصم هو زيادة التقسيط اللي لسه ما اتحصلتش: %', rem_mk; end if;
  tot := rem + d;
  if tot <= 0 then raise exception 'المتبقي بعد الخصم لازم يكون أكبر من صفر'; end if;

  left_a := tot; left_m := rem_mk + d;
  for i in 1..p_count loop
    amt := case when i = p_count then left_a else round(tot / p_count, 2) end;
    mk  := case when i = p_count then left_m else least(left_m, round((rem_mk + d) / p_count, 2)) end;
    if amt <= 0 or mk > amt then raise exception 'المبلغ صغير على عدد الأقساط ده'; end if;
    left_a := left_a - amt; left_m := left_m - mk;
    insert into installments (tenant_id, plan_id, seq, due_date, amount, markup)
    values (s.tenant_id, p.id, base + i, (p_first + make_interval(months => (i - 1) * p_interval))::date, amt, mk);
  end loop;

  if d <> 0 then
    perform set_config('app.posting', 'on', true);
    e := app_new_entry(s.tenant_id, current_date, case when d < 0 then 'خصم سداد مبكر' else 'زيادة إعادة جدولة' end || ' — ' || trim(p_reason), 'installment', p.id);
    perform app_line(s.tenant_id, e, app_acc(s.tenant_id, 'receivables'), d, s.customer_party_id, s.car_id);
    perform app_line(s.tenant_id, e, app_acc(s.tenant_id, 'deferred_installment_income'), -d);
    update installment_plans set markup = markup + d where id = p.id;
  end if;
  insert into installment_changes (tenant_id, plan_id, delta, reason, old_rows) values (s.tenant_id, p.id, d, trim(p_reason), old);
  perform app_sync_installments(p.id, current_date);
end $$;

create or replace function public.register_installment_cheque(p_installment uuid, p_no text, p_bank text, p_amount numeric, p_issue date, p_due date) returns uuid
language plpgsql security definer set search_path = public as $$
declare s sales; c uuid; n int;
begin
  select s2.* into s from installments i join installment_plans p on p.id = i.plan_id join sales s2 on s2.id = p.sale_id where i.id = p_installment;
  if not found or not app_can(s.tenant_id, 'payments', 'post') then raise exception 'غير مسموح'; end if;
  if s.status <> 'posted' then raise exception 'البيع مش مرحّل'; end if;
  if coalesce(trim(p_no), '') = '' or p_due is null or coalesce(p_amount, 0) <= 0 then raise exception 'اكتب رقم الشيك ومبلغه وتاريخ استحقاقه'; end if;
  select seq into n from installments where id = p_installment;
  c := register_cheque(s.tenant_id, 'in', s.customer_party_id, trim(p_no), p_bank, p_amount, p_issue, p_due, s.car_id, 'قسط رقم ' || n);
  update cheques set sale_id = s.id, installment_id = p_installment where id = c;
  return c;
end $$;

CREATE OR REPLACE FUNCTION public.post_sale(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sales; c cars; e uuid; t uuid; cost numeric; margin numeric; ti sale_trade_ins; tc uuid; ip installment_plans;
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

  if s.sale_type = 'installment' then
    select * into ip from installment_plans where sale_id = s.id for update;
    if not found then raise exception 'البيع بالتقسيط محتاج جدول أقساط'; end if;
    if ip.down_payment + ip.principal + coalesce((select value from sale_trade_ins where sale_id = s.id), 0) <> s.sale_price then
      raise exception 'جدول الأقساط مش مطابق لسعر البيع';
    end if;
    perform app_line(t, e, app_acc(t, 'receivables'),                  ip.markup, s.customer_party_id, c.id, 'زيادة التقسيط');
    perform app_line(t, e, app_acc(t, 'deferred_installment_income'), -ip.markup, null, null, 'زيادة التقسيط');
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
  if ip.id is not null then perform app_sync_installments(ip.id, s.sale_date); end if;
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
  perform app_unwind_installments(s.id);
  update cars  set status = 'available' where id = s.car_id;
  if tc.id is not null then
    update car_purchases set status = 'cancelled' where car_id = tc.id and journal_entry_id = j.id;
    update cars set status = 'returned_to_owner' where id = tc.id;
  end if;
  return e;
end $function$;

revoke execute on function public.app_installment_collected(uuid) from public, anon, authenticated;
revoke execute on function public.app_installment_paid(uuid) from public, anon, authenticated;
revoke execute on function public.app_sync_installments(uuid,date) from public, anon, authenticated;
revoke execute on function public.app_unwind_installments(uuid) from public, anon, authenticated;
revoke execute on function public.app_after_payment_installment() from public, anon, authenticated;
revoke execute on function public.app_after_cheque_installment() from public, anon, authenticated;
revoke execute on function public.app_after_reversal_installment() from public, anon, authenticated;
revoke execute on function public.installment_rows(uuid,uuid), public.save_installment_plan(uuid,jsonb),
  public.reschedule_installments(uuid,int,date,int,numeric,text), public.register_installment_cheque(uuid,text,text,numeric,date,date) from public, anon;
grant execute on function public.installment_rows(uuid,uuid), public.save_installment_plan(uuid,jsonb),
  public.reschedule_installments(uuid,int,date,int,numeric,text), public.register_installment_cheque(uuid,text,text,numeric,date,date) to authenticated;
grant execute on function public.installment_rows(uuid,uuid) to service_role;
notify pgrst, 'reload schema';
