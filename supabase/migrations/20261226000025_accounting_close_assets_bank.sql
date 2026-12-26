-- 25: الميزانية وإقفال السنة والأصول الثابتة والإهلاك وتسوية البنك.

-- ===== الحسابات الجديدة =====
create or replace function public.app_add_account(t uuid, p_code text, p_name text, p_type account_type, p_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from accounts where tenant_id = t and system_key = p_key) then return; end if;
  -- لو الكود مستخدم في حساب عمله المعرض بنفسه، ناخد كود جنبه
  insert into accounts (tenant_id, code, name, type, system_key)
  values (t, case when exists (select 1 from accounts where tenant_id = t and code = p_code) then p_code || '-S' else p_code end, p_name, p_type, p_key);
end $$;
revoke execute on function public.app_add_account(uuid,text,text,account_type,text) from public, anon, authenticated;

create or replace function public.app_ensure_close_accounts(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform app_add_account(t, '1500', 'الأصول الثابتة', 'asset', 'fixed_assets');
  perform app_add_account(t, '1590', 'مجمع إهلاك الأصول الثابتة', 'asset', 'accumulated_depreciation');
  perform app_add_account(t, '3300', 'الأرباح المرحلة', 'equity', 'retained_earnings');
  perform app_add_account(t, '5880', 'إهلاك الأصول الثابتة', 'expense', 'depreciation');
end $$;
revoke execute on function public.app_ensure_close_accounts(uuid) from public, anon, authenticated;

create or replace function public.app_after_tenant_accounts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.system_key = 'general_expenses' then
    perform app_ensure_accounts(new.tenant_id);
    perform app_ensure_close_accounts(new.tenant_id);
  end if;
  return null;
end $$;

select app_ensure_close_accounts(id) from tenants;

alter table public.journal_entries drop constraint journal_entries_source_type_check;
alter table public.journal_entries add constraint journal_entries_source_type_check check (source_type in
  ('purchase','car_expense','sale','payment','settlement','opening','manual','reversal','closing','depreciation','asset'));

-- ===== إقفال الفترة =====
alter table public.tenants add column if not exists books_locked_until date;

create or replace function public.app_guard_books_lock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.books_locked_until is distinct from old.books_locked_until and coalesce(current_setting('app.closing', true), '') <> 'on' then
    raise exception 'تاريخ الإقفال بيتغير من إقفال السنة بس';
  end if;
  return new;
end $$;
revoke execute on function public.app_guard_books_lock() from public, anon, authenticated;
create trigger tenants_books_lock before update on public.tenants for each row execute function public.app_guard_books_lock();

create or replace function public.app_block_closed_period() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.source_type <> 'closing' and new.entry_date <= (select books_locked_until from tenants where id = new.tenant_id) then
    raise exception 'الفترة دي مقفولة محاسبياً، سجل بتاريخ بعد الإقفال';
  end if;
  return new;
end $$;
revoke execute on function public.app_block_closed_period() from public, anon, authenticated;
create trigger journal_entries_closed_period before insert on public.journal_entries for each row execute function public.app_block_closed_period();

-- قيود الإقفال بتتشال من قائمة الدخل (p_closing = false) وبتفضل في الميزان والميزانية
drop function public.account_totals(uuid, date, date);
create function public.account_totals(p_tenant uuid, p_from date, p_to date, p_closing boolean default true)
returns table (code text, name text, type account_type, system_key text, debit numeric, credit numeric)
language sql stable set search_path = public as $$
  select a.code, a.name, a.type, a.system_key, sum(l.debit), sum(l.credit)
    from journal_lines l
    join journal_entries j on j.id = l.entry_id
    join accounts a on a.id = l.account_id
   where l.tenant_id = p_tenant and j.entry_date between p_from and p_to and (p_closing or j.source_type <> 'closing')
   group by a.code, a.name, a.type, a.system_key
   order by a.code;
$$;

create or replace function public.close_year(p_tenant uuid, p_year int) returns uuid
language plpgsql security definer set search_path = public as $$
declare d date := make_date(p_year, 12, 31); locked date; e uuid; r record; net numeric := 0;
begin
  if not app_can(p_tenant, 'accounting', 'post') then raise exception 'إقفال السنة محتاج صلاحية ترحيل في المحاسبة'; end if;
  select books_locked_until into locked from tenants where id = p_tenant for update;
  if d >= current_date then raise exception 'السنة لسه ما خلصتش'; end if;
  if locked >= d then raise exception 'السنة دي مقفولة قبل كده'; end if;
  perform set_config('app.posting', 'on', true);
  e := app_new_entry(p_tenant, d, 'إقفال سنة ' || p_year, 'closing', null);
  for r in
    select l.account_id, sum(l.debit - l.credit) as bal
      from journal_lines l join journal_entries j on j.id = l.entry_id join accounts a on a.id = l.account_id
     where l.tenant_id = p_tenant and j.entry_date <= d and a.type in ('revenue','expense')
     group by l.account_id having sum(l.debit - l.credit) <> 0
  loop
    perform app_line(p_tenant, e, r.account_id, -r.bal, null, null, 'إقفال');
    net := net + r.bal;
  end loop;
  perform app_line(p_tenant, e, app_acc(p_tenant, 'retained_earnings'), net, null, null, 'صافي نتيجة السنة');
  perform set_config('app.closing', 'on', true);
  update tenants set books_locked_until = d where id = p_tenant;
  perform set_config('app.closing', '', true);
  return e;
end $$;

-- فتح آخر سنة مقفولة: عكس قيد الإقفال بنفس تاريخه
create or replace function public.reopen_year(p_tenant uuid) returns void
language plpgsql security definer set search_path = public as $$
declare j journal_entries; e uuid; prev date;
begin
  if not app_can(p_tenant, 'accounting', 'post') then raise exception 'فتح السنة محتاج صلاحية ترحيل في المحاسبة'; end if;
  perform 1 from tenants where id = p_tenant for update;
  select * into j from journal_entries x where x.tenant_id = p_tenant and x.source_type = 'closing' and x.reverses_entry_id is null
    and not exists (select 1 from journal_entries y where y.reverses_entry_id = x.id)
    order by x.entry_date desc limit 1;
  if not found then raise exception 'مفيش سنة مقفولة'; end if;
  perform set_config('app.posting', 'on', true);
  insert into journal_entries (tenant_id, entry_date, description, source_type, reverses_entry_id)
  values (p_tenant, j.entry_date, 'إلغاء ' || j.description, 'closing', j.id) returning id into e;
  insert into journal_lines (tenant_id, entry_id, account_id, debit, credit, memo)
  select tenant_id, e, account_id, credit, debit, memo from journal_lines where entry_id = j.id;
  select max(x.entry_date) into prev from journal_entries x where x.tenant_id = p_tenant and x.source_type = 'closing' and x.reverses_entry_id is null
    and not exists (select 1 from journal_entries y where y.reverses_entry_id = x.id);
  perform set_config('app.closing', 'on', true);
  update tenants set books_locked_until = prev where id = p_tenant;
  perform set_config('app.closing', '', true);
end $$;

-- ===== الأصول الثابتة =====
create table public.fixed_assets (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  name          text not null check (length(name) between 1 and 120),
  cost          numeric(14,2) not null check (cost > 0),
  salvage       numeric(14,2) not null default 0 check (salvage >= 0),
  useful_months int not null check (useful_months between 1 and 600),
  acquired_on   date not null,
  accumulated   numeric(14,2) not null default 0,
  depreciated_to date,
  created_at    timestamptz not null default now(),
  check (salvage < cost),
  unique (tenant_id, id)
);
alter table public.fixed_assets enable row level security;
revoke all on public.fixed_assets from anon;
create policy fixed_assets_read on public.fixed_assets for select to authenticated using (app_can(tenant_id, 'accounting', 'view'));
create policy mfa_required on public.fixed_assets as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
create trigger fixed_assets_audit after insert or update or delete on public.fixed_assets for each row execute function app_audit();

-- p_box فاضي = أصل مملوك من قبل (يتقيد على رأس المال)
create or replace function public.add_fixed_asset(p_tenant uuid, p_name text, p_cost numeric, p_salvage numeric, p_months int, p_date date, p_box uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare a uuid; e uuid; credit_acc uuid;
begin
  if not app_can(p_tenant, 'accounting', 'create') then raise exception 'إضافة أصل محتاجة صلاحية إضافة في المحاسبة'; end if;
  if p_box is null then credit_acc := app_acc(p_tenant, 'capital');
  else
    select account_id into credit_acc from cash_boxes where id = p_box and tenant_id = p_tenant;
    if credit_acc is null then raise exception 'الخزنة مش موجودة'; end if;
  end if;
  insert into fixed_assets (tenant_id, name, cost, salvage, useful_months, acquired_on)
  values (p_tenant, trim(p_name), p_cost, coalesce(p_salvage, 0), p_months, p_date) returning id into a;
  perform set_config('app.posting', 'on', true);
  e := app_new_entry(p_tenant, p_date, 'شراء أصل ثابت: ' || trim(p_name), 'asset', a);
  perform app_line(p_tenant, e, app_acc(p_tenant, 'fixed_assets'), p_cost, null, null, p_name);
  perform app_line(p_tenant, e, credit_acc, -p_cost, null, null, p_name);
  return a;
end $$;

-- إهلاك القسط الثابت لحد آخر شهر خلص قبل أو عند p_to؛ تشغيله تاني لنفس الشهر مش بيكرر
create or replace function public.run_depreciation(p_tenant uuid, p_to date) returns numeric
language plpgsql security definer set search_path = public as $$
declare upto date := (date_trunc('month', p_to + 1) - interval '1 day')::date; r fixed_assets; months int; due numeric; e uuid; total numeric := 0;
begin
  if not app_can(p_tenant, 'accounting', 'post') then raise exception 'الإهلاك محتاج صلاحية ترحيل في المحاسبة'; end if;
  if upto > current_date then raise exception 'الشهر لسه ما خلصش'; end if;
  perform set_config('app.posting', 'on', true);
  for r in select * from fixed_assets where tenant_id = p_tenant and acquired_on <= upto and accumulated < cost - salvage for update loop
    months := (extract(year from upto)::int - extract(year from r.acquired_on)::int) * 12 + extract(month from upto)::int - extract(month from r.acquired_on)::int + 1;
    due := case when months >= r.useful_months then r.cost - r.salvage else round((r.cost - r.salvage) * months / r.useful_months, 2) end - r.accumulated;
    if due <= 0 then continue; end if;
    if e is null then e := app_new_entry(p_tenant, upto, 'إهلاك لحد ' || to_char(upto, 'YYYY-MM'), 'depreciation', null); end if;
    perform app_line(p_tenant, e, app_acc(p_tenant, 'depreciation'), due, null, null, r.name);
    perform app_line(p_tenant, e, app_acc(p_tenant, 'accumulated_depreciation'), -due, null, null, r.name);
    update fixed_assets set accumulated = accumulated + due, depreciated_to = upto where id = r.id;
    total := total + due;
  end loop;
  return total;
end $$;

-- ===== تسوية البنك =====
create table public.bank_matches (
  line_id        bigint primary key references public.journal_lines(id) on delete cascade,
  tenant_id      uuid not null references public.tenants(id) on delete cascade,
  cash_box_id    uuid not null,
  statement_date date not null,
  matched_by     uuid default auth.uid(),
  matched_at     timestamptz not null default now()
);
create index bank_matches_box_idx on public.bank_matches (tenant_id, cash_box_id);
alter table public.bank_matches enable row level security;
revoke all on public.bank_matches from anon;
create policy bank_matches_read on public.bank_matches for select to authenticated using (app_can(tenant_id, 'accounting', 'view'));
create policy mfa_required on public.bank_matches as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());

create or replace function public.set_bank_matches(p_tenant uuid, p_box uuid, p_statement date, p_add bigint[], p_remove bigint[]) returns void
language plpgsql security definer set search_path = public as $$
declare acc uuid;
begin
  if not app_can(p_tenant, 'accounting', 'edit') then raise exception 'التسوية محتاجة صلاحية تعديل في المحاسبة'; end if;
  select account_id into acc from cash_boxes where id = p_box and tenant_id = p_tenant;
  if acc is null then raise exception 'الخزنة مش موجودة'; end if;
  delete from bank_matches where tenant_id = p_tenant and cash_box_id = p_box and line_id = any(coalesce(p_remove, '{}'));
  insert into bank_matches (line_id, tenant_id, cash_box_id, statement_date)
  select l.id, p_tenant, p_box, p_statement from journal_lines l
   where l.tenant_id = p_tenant and l.account_id = acc and l.id = any(coalesce(p_add, '{}'))
  on conflict (line_id) do nothing;
end $$;

-- مجموع المتطابق (تجميع في قاعدة البيانات علشان ما يتقصش عند ١٠٠٠ سطر) والسطور اللي لسه
create or replace function public.bank_matched_total(p_tenant uuid, p_box uuid) returns numeric
language sql stable set search_path = public as $$
  select coalesce(sum(l.debit - l.credit), 0) from bank_matches m join journal_lines l on l.id = m.line_id
   where m.tenant_id = p_tenant and m.cash_box_id = p_box;
$$;
create or replace function public.bank_open_lines(p_tenant uuid, p_box uuid, p_to date)
returns table (id bigint, entry_date date, description text, debit numeric, credit numeric)
language sql stable set search_path = public as $$
  select l.id, j.entry_date, j.description, l.debit, l.credit
    from cash_boxes b join journal_lines l on l.account_id = b.account_id join journal_entries j on j.id = l.entry_id
   where b.id = p_box and b.tenant_id = p_tenant and l.tenant_id = p_tenant and j.entry_date <= p_to
     and not exists (select 1 from bank_matches m where m.line_id = l.id)
   order by j.entry_date, l.id limit 500;
$$;

do $$
declare f text;
begin
  foreach f in array array['account_totals(uuid,date,date,boolean)','close_year(uuid,int)','reopen_year(uuid)',
    'add_fixed_asset(uuid,text,numeric,numeric,int,date,uuid)','run_depreciation(uuid,date)',
    'set_bank_matches(uuid,uuid,date,bigint[],bigint[])','bank_matched_total(uuid,uuid)','bank_open_lines(uuid,uuid,date)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
