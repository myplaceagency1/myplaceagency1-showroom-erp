-- =====================================================================
-- اعتماد حركات الخزنة، طلبات الصرف العامة، المرتبات والعمولات
-- =====================================================================

-- ---------- 1) حسابات جديدة لكل معرض ----------
create or replace function app_ensure_accounts(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into accounts (tenant_id, code, name, type, system_key) values
    (t, '5400', 'المرتبات',                'expense', 'salaries'),
    (t, '5410', 'عمولات الموظفين',          'expense', 'staff_commissions'),
    (t, '5600', 'الإيجار',                  'expense', 'rent'),
    (t, '5700', 'الكهرباء والمرافق',        'expense', 'utilities'),
    (t, '5800', 'التسويق والإعلانات',       'expense', 'marketing')
  on conflict do nothing;
end $$;
revoke execute on function app_ensure_accounts(uuid) from anon, public, authenticated;

do $$
declare t uuid;
begin
  for t in select id from tenants loop perform app_ensure_accounts(t); end loop;
end $$;

-- المعرض الجديد ياخد الحسابات دي تلقائيًا
create or replace function app_after_tenant_accounts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.system_key = 'general_expenses' then perform app_ensure_accounts(new.tenant_id); end if;
  return null;
end $$;
revoke execute on function app_after_tenant_accounts() from anon, public, authenticated;
create trigger accounts_ensure_defaults after insert on accounts
  for each row execute function app_after_tenant_accounts();

-- ---------- 2) الاعتماد على حركات الخزنة + الصرف على بند مصروف ----------
alter table payments
  add column approved_by      uuid references auth.users(id),
  add column approved_at      timestamptz,
  add column rejected_by      uuid references auth.users(id),
  add column rejected_reason  text,
  add column expense_account_id uuid,
  add foreign key (tenant_id, expense_account_id) references accounts(tenant_id, id),
  alter column party_id drop not null;

alter table payments drop constraint payments_against_check;
alter table payments add constraint payments_against_check check (against in ('receivables','payables','expense'));
alter table payments add constraint payments_target_check check (
  (against = 'expense' and expense_account_id is not null and direction = 'out')
  or (against <> 'expense' and party_id is not null)
);

create or replace function post_payment(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p payments; e uuid; box_acc uuid; other_acc uuid; dir_sign numeric; descr text;
begin
  select * into p from payments where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_can(p.tenant_id, 'payments', 'post') then raise exception 'غير مسموح'; end if;
  if p.status <> 'draft' then raise exception 'المستند مش مسودة'; end if;

  select account_id into box_acc from cash_boxes where id = p.cash_box_id;
  if p.against = 'expense' then
    other_acc := p.expense_account_id;
  else
    other_acc := app_acc(p.tenant_id, p.against);
  end if;
  dir_sign := case when p.direction = 'in' then 1 else -1 end;
  descr := case when p.direction = 'in' then 'قبض' else 'صرف' end || coalesce(' — ' || p.notes, '');

  perform set_config('app.posting', 'on', true);
  e := app_new_entry(p.tenant_id, p.payment_date, descr, 'payment', p.id);
  perform app_line(p.tenant_id, e, box_acc,    dir_sign * p.amount, null,       p.car_id);
  perform app_line(p.tenant_id, e, other_acc, -dir_sign * p.amount, p.party_id, p.car_id);

  update payments set status = 'posted', journal_entry_id = e, approved_by = auth.uid(), approved_at = now()
   where id = p.id;
  return e;
end $$;

create or replace function reject_payment(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare p payments;
begin
  select * into p from payments where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  if not app_can(p.tenant_id, 'payments', 'post') then raise exception 'غير مسموح'; end if;
  if p.status <> 'draft' then raise exception 'المستند مش مسودة'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'اكتب سبب الرفض'; end if;
  perform set_config('app.posting', 'on', true);
  update payments set status = 'cancelled', rejected_by = auth.uid(), rejected_reason = p_reason where id = p.id;
  -- لو كان عربون حجز، الحجز يتلغي والعربية ترجع متاحة
  if p.reservation_id is not null then
    update reservations set status = 'expired' where id = p.reservation_id and status = 'active';
  end if;
end $$;

-- ---------- 3) المرتبات والعمولات ----------
alter table parties add column is_employee boolean not null default false;

create table employee_pay (
  tenant_id        uuid not null references tenants(id) on delete cascade,
  user_id          uuid not null references auth.users(id) on delete cascade,
  base_salary      numeric(14,2) not null default 0 check (base_salary >= 0),
  commission_type  text not null default 'none'
                   check (commission_type in ('none','percent_price','percent_profit','fixed_per_car')),
  commission_value numeric(14,4) not null default 0 check (commission_value >= 0),
  party_id         uuid,                       -- حساب الموظف في الأطراف (للمستحقات والصرف)
  updated_at       timestamptz not null default now(),
  primary key (tenant_id, user_id),
  foreign key (tenant_id, party_id) references parties(tenant_id, id)
);

create table payroll_runs (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references tenants(id) on delete cascade,
  period           date not null check (extract(day from period) = 1),   -- أول يوم في الشهر
  status           doc_status not null default 'draft',
  journal_entry_id uuid,
  notes            text,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  approved_by      uuid references auth.users(id),
  approved_at      timestamptz,
  unique (tenant_id, id),
  foreign key (tenant_id, journal_entry_id) references journal_entries(tenant_id, id)
);
create unique index payroll_one_per_month on payroll_runs (tenant_id, period) where status <> 'cancelled';

create table payroll_lines (
  id            bigint generated always as identity primary key,
  tenant_id     uuid not null,
  run_id        uuid not null,
  user_id       uuid not null references auth.users(id),
  party_id      uuid not null,
  employee_name text not null,
  base_salary   numeric(14,2) not null default 0,
  sales_count   int not null default 0,
  sales_total   numeric(14,2) not null default 0,
  profit_total  numeric(14,2) not null default 0,
  commission    numeric(14,2) not null default 0,
  bonus         numeric(14,2) not null default 0 check (bonus >= 0),
  deduction     numeric(14,2) not null default 0 check (deduction >= 0),
  net           numeric(14,2) generated always as (base_salary + commission + bonus - deduction) stored,
  notes         text,
  foreign key (tenant_id, run_id)   references payroll_runs(tenant_id, id) on delete cascade,
  foreign key (tenant_id, party_id) references parties(tenant_id, id),
  check (base_salary + commission + bonus - deduction >= 0)
);

-- الكشف بعد الاعتماد ما يتعدلش
create or replace function app_lock_payroll_lines() returns trigger
language plpgsql set search_path = public as $$
declare s doc_status;
begin
  select status into s from payroll_runs where id = coalesce(new.run_id, old.run_id);
  if s <> 'draft' and coalesce(current_setting('app.posting', true), '') <> 'on' then
    raise exception 'كشف المرتبات معتمد ومينفعش يتعدل';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function app_lock_payroll_lines() from anon, public, authenticated;
create trigger payroll_lines_lock before update or delete on payroll_lines
  for each row execute function app_lock_payroll_lines();
create trigger payroll_runs_lock before update or delete on payroll_runs
  for each row execute function app_lock_posted();
create trigger employee_pay_audit after insert or update or delete on employee_pay
  for each row execute function app_audit();

-- حساب الموظف في الأطراف (بيتعمل مرة واحدة)
create or replace function app_employee_party(t uuid, u uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; nm text;
begin
  select party_id into pid from employee_pay where tenant_id = t and user_id = u;
  if pid is not null then return pid; end if;
  select coalesce(nullif(full_name, ''), 'موظف') into nm from profiles where id = u;
  insert into parties (tenant_id, name, phone, is_employee)
  values (t, nm, (select phone from profiles where id = u), true) returning id into pid;
  insert into employee_pay (tenant_id, user_id, party_id) values (t, u, pid)
  on conflict (tenant_id, user_id) do update set party_id = excluded.party_id;
  return pid;
end $$;
revoke execute on function app_employee_party(uuid, uuid) from anon, public, authenticated;

-- ضبط مرتب وعمولة موظف
create or replace function set_employee_pay(p_tenant uuid, p_user uuid, p_base numeric,
                                            p_type text, p_value numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app_can(p_tenant, 'payroll', 'edit') then raise exception 'غير مسموح'; end if;
  if not exists (select 1 from memberships where tenant_id = p_tenant and user_id = p_user) then
    raise exception 'الموظف مش في المعرض ده';
  end if;
  perform app_employee_party(p_tenant, p_user);
  update employee_pay set base_salary = coalesce(p_base, 0), commission_type = p_type,
                          commission_value = coalesce(p_value, 0), updated_at = now()
   where tenant_id = p_tenant and user_id = p_user;
end $$;

-- تجهيز كشف مرتبات شهر: المرتب الأساسي + العمولة من المبيعات المرحّلة في الشهر
create or replace function generate_payroll(p_tenant uuid, p_period date) returns uuid
language plpgsql security definer set search_path = public as $$
declare run uuid; per date := date_trunc('month', p_period)::date; ep record;
        cnt int; tot numeric; prof numeric; comm numeric;
begin
  if not app_can(p_tenant, 'payroll', 'create') then raise exception 'غير مسموح'; end if;
  if exists (select 1 from payroll_runs where tenant_id = p_tenant and period = per and status = 'posted') then
    raise exception 'كشف الشهر ده معتمد بالفعل';
  end if;
  delete from payroll_runs where tenant_id = p_tenant and period = per and status = 'draft';
  insert into payroll_runs (tenant_id, period) values (p_tenant, per) returning id into run;

  for ep in
    select e.*, coalesce(nullif(p.full_name, ''), 'موظف') as nm
      from employee_pay e
      join memberships m on m.tenant_id = e.tenant_id and m.user_id = e.user_id and m.status = 'active'
      left join profiles p on p.id = e.user_id
     where e.tenant_id = p_tenant and (e.base_salary > 0 or e.commission_type <> 'none')
  loop
    select count(*), coalesce(sum(s.sale_price), 0), coalesce(sum(cp.profit), 0)
      into cnt, tot, prof
      from sales s
      left join car_profitability cp on cp.car_id = s.car_id
     where s.tenant_id = p_tenant and s.status = 'posted' and s.salesperson_id = ep.user_id
       and s.sale_date >= per and s.sale_date < (per + interval '1 month');

    comm := case ep.commission_type
              when 'percent_price'  then round(tot * ep.commission_value / 100, 2)
              when 'percent_profit' then round(greatest(prof, 0) * ep.commission_value / 100, 2)
              when 'fixed_per_car'  then round(cnt * ep.commission_value, 2)
              else 0 end;

    insert into payroll_lines (tenant_id, run_id, user_id, party_id, employee_name, base_salary,
                               sales_count, sales_total, profit_total, commission)
    values (p_tenant, run, ep.user_id, app_employee_party(p_tenant, ep.user_id), ep.nm, ep.base_salary,
            cnt, tot, prof, comm);
  end loop;
  return run;
end $$;

-- اعتماد الكشف: مصروف مرتبات وعمولات، ومستحق لكل موظف في حسابه
create or replace function post_payroll(p_run uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r payroll_runs; e uuid; l record; sal numeric; com numeric;
begin
  select * into r from payroll_runs where id = p_run for update;
  if not found then raise exception 'الكشف غير موجود'; end if;
  if not app_can(r.tenant_id, 'payroll', 'post') then raise exception 'غير مسموح'; end if;
  if r.status <> 'draft' then raise exception 'الكشف مش مسودة'; end if;
  if not exists (select 1 from payroll_lines where run_id = r.id and net > 0) then raise exception 'الكشف فاضي'; end if;

  select coalesce(sum(base_salary + bonus - deduction), 0), coalesce(sum(commission), 0)
    into sal, com from payroll_lines where run_id = r.id;

  perform set_config('app.posting', 'on', true);
  e := app_new_entry(r.tenant_id, (r.period + interval '1 month' - interval '1 day')::date,
                     'مرتبات وعمولات شهر ' || to_char(r.period, 'MM/YYYY'), 'manual', r.id);
  perform app_line(r.tenant_id, e, app_acc(r.tenant_id, 'salaries'), sal);
  perform app_line(r.tenant_id, e, app_acc(r.tenant_id, 'staff_commissions'), com);
  for l in select * from payroll_lines where run_id = r.id and net > 0 loop
    perform app_line(r.tenant_id, e, app_acc(r.tenant_id, 'payables'), -l.net, l.party_id, null,
                     'مستحق ' || to_char(r.period, 'MM/YYYY'));
  end loop;

  update payroll_runs set status = 'posted', journal_entry_id = e, approved_by = auth.uid(), approved_at = now()
   where id = r.id;
  return e;
end $$;

-- ---------- 4) صلاحيات قسم المرتبات ----------
update roles set permissions = permissions || '{"payroll":["view","create","edit","delete","post"]}'
 where key = 'general_manager';
update roles set permissions = permissions || '{"payroll":["view","create","edit","post"]}'
 where key = 'accountant';
update roles set permissions = permissions || '{"payroll":["view"]}'
 where key in ('branch_manager','sales_manager');

-- الأدوار الافتراضية للمعارض الجديدة تاخد صلاحيات المرتبات
create or replace function app_after_roles_seed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.key in ('general_manager') and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view","create","edit","delete","post"]}';
  elsif new.key = 'accountant' and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view","create","edit","post"]}';
  elsif new.key in ('branch_manager','sales_manager') and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view"]}';
  end if;
  return new;
end $$;
revoke execute on function app_after_roles_seed() from anon, public, authenticated;
create trigger roles_default_payroll before insert on roles for each row execute function app_after_roles_seed();

alter table employee_pay  enable row level security;
alter table payroll_runs  enable row level security;
alter table payroll_lines enable row level security;

create policy employee_pay_read on employee_pay for select to authenticated
  using (user_id = auth.uid() or app_can(tenant_id, 'payroll', 'view'));
create policy payroll_runs_read on payroll_runs for select to authenticated
  using (app_can(tenant_id, 'payroll', 'view'));
create policy payroll_runs_delete on payroll_runs for delete to authenticated
  using (app_can(tenant_id, 'payroll', 'delete'));
create policy payroll_lines_read on payroll_lines for select to authenticated
  using (user_id = auth.uid() or app_can(tenant_id, 'payroll', 'view'));
create policy payroll_lines_update on payroll_lines for update to authenticated
  using (app_can(tenant_id, 'payroll', 'edit')) with check (app_can(tenant_id, 'payroll', 'edit'));

revoke execute on all functions in schema public from anon, public;
grant execute on function reject_payment(uuid, text)                        to authenticated;
grant execute on function set_employee_pay(uuid, uuid, numeric, text, numeric) to authenticated;
grant execute on function generate_payroll(uuid, date)                      to authenticated;
grant execute on function post_payroll(uuid)                                to authenticated;
