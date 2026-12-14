-- =====================================================================
-- الحسابات المفصلة: الشركاء ورأس المال، العهد والسلف، الشيكات، أنواع المصاريف، والقيود من إكسيل
-- =====================================================================

alter table parties add column is_partner boolean not null default false;

-- حسابات جديدة لكل معرض (والمعرض الجديد بياخدها تلقائيًا)
create or replace function app_ensure_accounts(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into accounts (tenant_id, code, name, type, system_key) values
    (t, '5400', 'المرتبات',                'expense', 'salaries'),
    (t, '5410', 'عمولات الموظفين',          'expense', 'staff_commissions'),
    (t, '5600', 'الإيجار',                  'expense', 'rent'),
    (t, '5700', 'الكهرباء والمرافق',        'expense', 'utilities'),
    (t, '5800', 'التسويق والإعلانات',       'expense', 'marketing'),
    (t, '5810', 'وقود ومواصلات',            'expense', 'transport'),
    (t, '5820', 'صيانة المعرض',             'expense', 'premises_maintenance'),
    (t, '5830', 'ضيافة',                    'expense', 'hospitality'),
    (t, '5840', 'رسوم حكومية وتراخيص',      'expense', 'gov_fees'),
    (t, '5850', 'تليفونات وإنترنت',          'expense', 'telecom'),
    (t, '5860', 'مصاريف بنكية',             'expense', 'bank_fees'),
    (t, '5870', 'أدوات مكتبية ومطبوعات',    'expense', 'office_supplies'),
    (t, '1250', 'أوراق قبض (شيكات تحت التحصيل)', 'asset', 'notes_receivable'),
    (t, '1400', 'عهد الموظفين',             'asset',   'employee_custody'),
    (t, '1410', 'سلف الموظفين',             'asset',   'employee_advances'),
    (t, '2150', 'أوراق دفع (شيكات صادرة)',   'liability', 'notes_payable'),
    (t, '3200', 'مسحوبات الشركاء',          'equity',  'partner_drawings')
  on conflict do nothing;
end $$;
revoke execute on function app_ensure_accounts(uuid) from anon, public, authenticated;
do $$ declare t uuid; begin for t in select id from tenants loop perform app_ensure_accounts(t); end loop; end $$;

-- ---------------------------------------------------------------------
-- مستندات مالية: رأس مال، مسحوبات، عهد، سلف
-- ---------------------------------------------------------------------
create table finance_docs (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references tenants(id) on delete cascade,
  kind               text not null check (kind in ('capital_in','capital_out','drawing','custody_out','custody_settle','custody_return','advance_out','advance_repay')),
  party_id           uuid not null,
  cash_box_id        uuid,
  expense_account_id uuid,
  amount             numeric(14,2) not null check (amount > 0),
  doc_date           date not null default current_date,
  notes              text,
  status             text not null default 'draft' check (status in ('draft','posted','rejected')),
  journal_entry_id   uuid references journal_entries(id),
  created_by         uuid default auth.uid(),
  approved_by        uuid,
  created_at         timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, party_id) references parties(tenant_id, id),
  foreign key (tenant_id, cash_box_id) references cash_boxes(tenant_id, id),
  foreign key (tenant_id, expense_account_id) references accounts(tenant_id, id),
  check ((kind = 'custody_settle') = (expense_account_id is not null)),
  check (kind = 'custody_settle' or cash_box_id is not null)
);
alter table finance_docs enable row level security;
create policy finance_docs_read on finance_docs for select to authenticated
  using (app_can(tenant_id, 'cash_boxes', 'view') or created_by = auth.uid());
create policy finance_docs_insert on finance_docs for insert to authenticated
  with check (app_can(tenant_id, 'payments', 'create') and status = 'draft');
create policy finance_docs_delete on finance_docs for delete to authenticated
  using (status = 'draft' and (created_by = auth.uid() or app_can(tenant_id, 'payments', 'delete')));
create trigger finance_docs_audit after insert or update or delete on finance_docs for each row execute function app_audit();

create or replace function post_finance_doc(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare d finance_docs; e uuid; box uuid; a_cap uuid; descr text; t uuid;
begin
  select * into d from finance_docs where id = p_id for update;
  if not found then raise exception 'المستند غير موجود'; end if;
  t := d.tenant_id;
  if not app_can(t, 'payments', 'post') then raise exception 'غير مسموح'; end if;
  if d.status <> 'draft' then raise exception 'المستند مش مسودة'; end if;
  if d.cash_box_id is not null then select account_id into box from cash_boxes where id = d.cash_box_id; end if;
  descr := case d.kind
    when 'capital_in' then 'إيداع رأس مال' when 'capital_out' then 'سحب من رأس المال' when 'drawing' then 'مسحوبات شريك'
    when 'custody_out' then 'صرف عهدة' when 'custody_settle' then 'تسوية عهدة بمصروف' when 'custody_return' then 'رد عهدة'
    when 'advance_out' then 'سلفة موظف' else 'سداد سلفة' end || coalesce(' — ' || d.notes, '');

  perform set_config('app.posting', 'on', true);
  e := app_new_entry(t, d.doc_date, descr, 'manual', d.id);
  case d.kind
    when 'capital_in' then
      perform app_line(t, e, box, d.amount); perform app_line(t, e, app_acc(t, 'capital'), -d.amount, d.party_id);
    when 'capital_out' then
      perform app_line(t, e, app_acc(t, 'capital'), d.amount, d.party_id); perform app_line(t, e, box, -d.amount);
    when 'drawing' then
      perform app_line(t, e, app_acc(t, 'partner_drawings'), d.amount, d.party_id); perform app_line(t, e, box, -d.amount);
    when 'custody_out' then
      perform app_line(t, e, app_acc(t, 'employee_custody'), d.amount, d.party_id); perform app_line(t, e, box, -d.amount);
    when 'custody_settle' then
      perform app_line(t, e, d.expense_account_id, d.amount, d.party_id); perform app_line(t, e, app_acc(t, 'employee_custody'), -d.amount, d.party_id);
    when 'custody_return' then
      perform app_line(t, e, box, d.amount); perform app_line(t, e, app_acc(t, 'employee_custody'), -d.amount, d.party_id);
    when 'advance_out' then
      perform app_line(t, e, app_acc(t, 'employee_advances'), d.amount, d.party_id); perform app_line(t, e, box, -d.amount);
    when 'advance_repay' then
      perform app_line(t, e, box, d.amount); perform app_line(t, e, app_acc(t, 'employee_advances'), -d.amount, d.party_id);
  end case;
  update finance_docs set status = 'posted', journal_entry_id = e, approved_by = auth.uid() where id = d.id;
  return e;
end $$;

create or replace function reject_finance_doc(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  select tenant_id into t from finance_docs where id = p_id and status = 'draft';
  if t is null or not app_can(t, 'payments', 'post') then raise exception 'غير مسموح'; end if;
  update finance_docs set status = 'rejected', approved_by = auth.uid() where id = p_id;
end $$;

-- أرصدة الشركاء والعهد والسلف لكل طرف
create or replace function finance_balances(p_tenant uuid)
returns table (party_id uuid, name text, capital numeric, drawings numeric, custody numeric, advances numeric)
language sql stable security definer set search_path = public as $$
  select p.id, p.name,
    coalesce(sum(l.credit - l.debit) filter (where a.system_key = 'capital'), 0),
    coalesce(sum(l.debit - l.credit) filter (where a.system_key = 'partner_drawings'), 0),
    coalesce(sum(l.debit - l.credit) filter (where a.system_key = 'employee_custody'), 0),
    coalesce(sum(l.debit - l.credit) filter (where a.system_key = 'employee_advances'), 0)
  from parties p
  join journal_lines l on l.party_id = p.id and l.tenant_id = p_tenant
  join accounts a on a.id = l.account_id and a.system_key in ('capital','partner_drawings','employee_custody','employee_advances')
  where p.tenant_id = p_tenant and app_can(p_tenant, 'cash_boxes', 'view')
  group by p.id, p.name;
$$;

-- ---------------------------------------------------------------------
-- الشيكات: أوراق قبض وأوراق دفع
-- ---------------------------------------------------------------------
create table cheques (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references tenants(id) on delete cascade,
  direction      text not null check (direction in ('in','out')),
  party_id       uuid not null,
  cheque_no      text not null,
  bank_name      text,
  amount         numeric(14,2) not null check (amount > 0),
  issue_date     date not null default current_date,
  due_date       date not null,
  status         text not null default 'pending' check (status in ('pending','cleared','bounced','cancelled')),
  cash_box_id    uuid,          -- البنك اللي اتحصّل فيه أو اتصرف منه
  car_id         uuid,
  notes          text,
  entry_id       uuid references journal_entries(id),
  settle_entry_id uuid references journal_entries(id),
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, party_id) references parties(tenant_id, id),
  foreign key (tenant_id, cash_box_id) references cash_boxes(tenant_id, id),
  foreign key (tenant_id, car_id) references cars(tenant_id, id)
);
create index cheques_due_idx on cheques (tenant_id, status, due_date);
alter table cheques enable row level security;
create policy cheques_read on cheques for select to authenticated using (app_can(tenant_id, 'payments', 'view') or app_can(tenant_id, 'cash_boxes', 'view'));
create trigger cheques_audit after insert or update or delete on cheques for each row execute function app_audit();

-- تسجيل الشيك: القبض بيقلل مديونية العميل ويدخل أوراق القبض، والدفع بيقلل اللي علينا ويدخل أوراق الدفع
create or replace function register_cheque(p_tenant uuid, p_direction text, p_party uuid, p_no text, p_bank text, p_amount numeric,
  p_issue date, p_due date, p_car uuid, p_notes text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c uuid; e uuid;
begin
  if not app_can(p_tenant, 'payments', 'post') then raise exception 'تسجيل الشيكات محتاج صلاحية اعتماد المدفوعات'; end if;
  if p_direction not in ('in','out') then raise exception 'نوع الشيك غلط'; end if;
  insert into cheques (tenant_id, direction, party_id, cheque_no, bank_name, amount, issue_date, due_date, car_id, notes)
  values (p_tenant, p_direction, p_party, p_no, p_bank, p_amount, coalesce(p_issue, current_date), p_due, p_car, p_notes) returning id into c;
  perform set_config('app.posting', 'on', true);
  e := app_new_entry(p_tenant, coalesce(p_issue, current_date),
        case when p_direction = 'in' then 'استلام شيك رقم ' else 'إصدار شيك رقم ' end || p_no, 'payment', c);
  if p_direction = 'in' then
    perform app_line(p_tenant, e, app_acc(p_tenant, 'notes_receivable'), p_amount, p_party, p_car);
    perform app_line(p_tenant, e, app_acc(p_tenant, 'receivables'), -p_amount, p_party, p_car);
  else
    perform app_line(p_tenant, e, app_acc(p_tenant, 'payables'), p_amount, p_party, p_car);
    perform app_line(p_tenant, e, app_acc(p_tenant, 'notes_payable'), -p_amount, p_party, p_car);
  end if;
  update cheques set entry_id = e where id = c;
  return c;
end $$;

-- تحصيل/صرف الشيك من البنك، أو رجوعه
create or replace function settle_cheque(p_id uuid, p_action text, p_box uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare q cheques; e uuid; box uuid; t uuid;
begin
  select * into q from cheques where id = p_id for update;
  if not found then raise exception 'الشيك غير موجود'; end if;
  t := q.tenant_id;
  if not app_can(t, 'payments', 'post') then raise exception 'غير مسموح'; end if;
  if q.status <> 'pending' then raise exception 'الشيك اتقفل قبل كده'; end if;
  perform set_config('app.posting', 'on', true);
  if p_action = 'clear' then
    select account_id into box from cash_boxes where id = p_box and tenant_id = t;
    if box is null then raise exception 'اختار البنك'; end if;
    e := app_new_entry(t, coalesce(p_date, current_date), 'تحصيل/صرف شيك رقم ' || q.cheque_no, 'payment', q.id);
    if q.direction = 'in' then
      perform app_line(t, e, box, q.amount);
      perform app_line(t, e, app_acc(t, 'notes_receivable'), -q.amount, q.party_id, q.car_id);
    else
      perform app_line(t, e, app_acc(t, 'notes_payable'), q.amount, q.party_id, q.car_id);
      perform app_line(t, e, box, -q.amount);
    end if;
    update cheques set status = 'cleared', cash_box_id = p_box, settle_entry_id = e where id = q.id;
  elsif p_action in ('bounce','cancel') then
    e := app_new_entry(t, coalesce(p_date, current_date),
          case when p_action = 'bounce' then 'رجوع شيك رقم ' else 'إلغاء شيك رقم ' end || q.cheque_no, 'payment', q.id);
    if q.direction = 'in' then
      perform app_line(t, e, app_acc(t, 'receivables'), q.amount, q.party_id, q.car_id);
      perform app_line(t, e, app_acc(t, 'notes_receivable'), -q.amount, q.party_id, q.car_id);
    else
      perform app_line(t, e, app_acc(t, 'notes_payable'), q.amount, q.party_id, q.car_id);
      perform app_line(t, e, app_acc(t, 'payables'), -q.amount, q.party_id, q.car_id);
    end if;
    update cheques set status = case when p_action = 'bounce' then 'bounced' else 'cancelled' end, settle_entry_id = e where id = q.id;
  else
    raise exception 'إجراء غير معروف';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- قيد يدوي (ومنه رفع القيود والأرصدة الافتتاحية من إكسيل)
-- p_lines: [{"code":"1100","debit":100,"credit":0,"party":"اسم الطرف","memo":"..."}]
-- ---------------------------------------------------------------------
create or replace function post_manual_entry(p_tenant uuid, p_date date, p_description text, p_lines jsonb, p_source text default 'manual')
returns uuid language plpgsql security definer set search_path = public as $$
declare e uuid; ln jsonb; acc uuid; pty uuid; dr numeric; cr numeric; tot_d numeric := 0; tot_c numeric := 0;
begin
  if not app_can(p_tenant, 'accounting', 'create') then raise exception 'تسجيل القيود محتاج صلاحية إضافة في المحاسبة'; end if;
  if jsonb_array_length(coalesce(p_lines, '[]')) < 2 then raise exception 'القيد محتاج سطرين على الأقل'; end if;
  perform set_config('app.posting', 'on', true);
  e := app_new_entry(p_tenant, coalesce(p_date, current_date), coalesce(nullif(trim(p_description), ''), 'قيد يدوي'),
                     case when p_source = 'opening' then 'opening' else 'manual' end, null);
  for ln in select * from jsonb_array_elements(p_lines) loop
    select id into acc from accounts where tenant_id = p_tenant and code = trim(ln->>'code');
    if acc is null then raise exception 'كود الحساب % مش موجود في دليل الحسابات', ln->>'code'; end if;
    dr := coalesce(nullif(ln->>'debit', '')::numeric, 0);
    cr := coalesce(nullif(ln->>'credit', '')::numeric, 0);
    if dr < 0 or cr < 0 or (dr > 0 and cr > 0) then raise exception 'السطر بتاع الحساب % لازم يبقى مدين أو دائن بس', ln->>'code'; end if;
    pty := null;
    if coalesce(trim(ln->>'party'), '') <> '' then
      select id into pty from parties where tenant_id = p_tenant and name = trim(ln->>'party') limit 1;
      if pty is null then
        insert into parties (tenant_id, name) values (p_tenant, trim(ln->>'party')) returning id into pty;
      end if;
    end if;
    perform app_line(p_tenant, e, acc, dr - cr, pty, null, nullif(ln->>'memo', ''));
    tot_d := tot_d + dr; tot_c := tot_c + cr;
  end loop;
  if round(tot_d, 2) <> round(tot_c, 2) then raise exception 'القيد مش متزن: مدين % ودائن %', tot_d, tot_c; end if;
  return e;
end $$;

revoke execute on function post_finance_doc(uuid) from anon, public;
revoke execute on function reject_finance_doc(uuid) from anon, public;
revoke execute on function finance_balances(uuid) from anon, public;
revoke execute on function register_cheque(uuid, text, uuid, text, text, numeric, date, date, uuid, text) from anon, public;
revoke execute on function settle_cheque(uuid, text, uuid, date) from anon, public;
revoke execute on function post_manual_entry(uuid, date, text, jsonb, text) from anon, public;
grant execute on function post_finance_doc(uuid), reject_finance_doc(uuid), finance_balances(uuid),
  register_cheque(uuid, text, uuid, text, text, numeric, date, date, uuid, text), settle_cheque(uuid, text, uuid, date),
  post_manual_entry(uuid, date, text, jsonb, text) to authenticated;
