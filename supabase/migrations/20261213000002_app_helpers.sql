-- =====================================================================
-- مساعدات للتطبيق: إضافة أعضاء، ربط الحجز بحالة العربية، حماية حالة البيع
-- =====================================================================

-- إضافة مستخدم مسجل بالفعل لمعرض بالإيميل (المالك فقط)
create or replace function add_member_by_email(p_tenant uuid, p_email text, p_role member_role)
returns void language plpgsql security definer set search_path = public, auth as $$
declare u uuid;
begin
  if not app_has_role(p_tenant, array['owner']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then
    raise exception 'مفيش مستخدم مسجل بالإيميل ده؛ خليه يعمل حساب الأول';
  end if;
  insert into memberships (tenant_id, user_id, role) values (p_tenant, u, p_role)
  on conflict (tenant_id, user_id) do update set role = excluded.role, is_active = true;
end $$;
grant execute on function add_member_by_email(uuid, text, member_role) to authenticated;

-- قائمة أعضاء المعرض مع الإيميل (للمالك والمدير)
create or replace function list_members(p_tenant uuid)
returns table (user_id uuid, email text, full_name text, role member_role, is_active boolean)
language sql stable security definer set search_path = public, auth as $$
  select m.user_id, u.email::text, p.full_name, m.role, m.is_active
    from memberships m
    join auth.users u on u.id = m.user_id
    left join profiles p on p.id = m.user_id
   where m.tenant_id = p_tenant
     and app_has_role(p_tenant, array['owner','manager']::member_role[])
   order by m.created_at;
$$;
grant execute on function list_members(uuid) to authenticated;

-- الحجز بيغير حالة العربية تلقائيًا
create or replace function app_sync_reservation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'active' then
    update cars set status = 'reserved' where id = new.car_id and status = 'available';
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status in ('refunded','forfeited','expired') then
    update cars set status = 'available' where id = new.car_id and status = 'reserved';
  end if;
  return new;
end $$;

create trigger reservations_sync_car
  after insert or update of status on reservations
  for each row execute function app_sync_reservation();

-- الحجز ما ينفعش على عربية مش متاحة
create or replace function app_check_reservation() returns trigger
language plpgsql security definer set search_path = public as $$
declare s car_status;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    select status into s from cars where id = new.car_id;
    if s <> 'available' then
      raise exception 'العربية مش متاحة للحجز (الحالة: %)', s;
    end if;
  end if;
  return new;
end $$;

create trigger reservations_check
  before insert or update of status on reservations
  for each row execute function app_check_reservation();

-- حالة "مباعة" ما تتحطش ولا تتشال يدويًا، بس من دوال البيع
create or replace function app_guard_car_status() returns trigger
language plpgsql as $$
begin
  if new.status is distinct from old.status
     and coalesce(current_setting('app.posting', true), '') <> 'on'
     and (new.status = 'sold' or old.status = 'sold') then
    raise exception 'حالة البيع بتتغير من شاشة البيع فقط';
  end if;
  return new;
end $$;

create trigger cars_guard_status
  before update of status on cars
  for each row execute function app_guard_car_status();

-- مصادرة العربون: العربون المدفوع بيتحول من رصيد العميل لإيرادات أخرى، والعربية ترجع متاحة
create or replace function forfeit_reservation(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r reservations; paid numeric; e uuid;
begin
  select * into r from reservations where id = p_id for update;
  if not found then raise exception 'الحجز غير موجود'; end if;
  if not app_has_role(r.tenant_id, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  if r.status <> 'active' then raise exception 'الحجز مش نشط'; end if;

  select coalesce(sum(case when direction = 'in' then amount else -amount end), 0) into paid
    from payments where reservation_id = r.id and status = 'posted';

  perform set_config('app.posting', 'on', true);
  if paid > 0 then
    e := app_new_entry(r.tenant_id, current_date, 'مصادرة عربون حجز', 'manual', r.id);
    perform app_line(r.tenant_id, e, app_acc(r.tenant_id, 'receivables'),  paid, r.party_id, r.car_id, 'عربون مصادر');
    perform app_line(r.tenant_id, e, app_acc(r.tenant_id, 'other_income'), -paid, null,      r.car_id);
  end if;
  update reservations set status = 'forfeited' where id = r.id;
  return e;
end $$;
grant execute on function forfeit_reservation(uuid) to authenticated;

-- تحويل بين خزنتين (مثلًا إيداع نقدية في البنك)
create or replace function transfer_between_boxes(p_from uuid, p_to uuid, p_amount numeric,
                                                  p_date date default current_date, p_notes text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare f cash_boxes; t cash_boxes; e uuid;
begin
  select * into f from cash_boxes where id = p_from;
  select * into t from cash_boxes where id = p_to;
  if f.id is null or t.id is null or f.tenant_id <> t.tenant_id then raise exception 'الخزن غير صحيحة'; end if;
  if f.id = t.id then raise exception 'اختار خزنتين مختلفتين'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'المبلغ لازم يكون أكبر من صفر'; end if;
  if not app_has_role(f.tenant_id, array['owner','manager','accountant']::member_role[]) then
    raise exception 'غير مسموح';
  end if;
  e := app_new_entry(f.tenant_id, p_date, 'تحويل من ' || f.name || ' إلى ' || t.name || coalesce(' — ' || p_notes, ''), 'manual', null);
  perform app_line(f.tenant_id, e, t.account_id,  p_amount);
  perform app_line(f.tenant_id, e, f.account_id, -p_amount);
  return e;
end $$;
grant execute on function transfer_between_boxes(uuid, uuid, numeric, date, text) to authenticated;

-- مجاميع الحسابات في فترة (لقائمة الدخل) — بتحترم صلاحيات قراءة القيود
create or replace function account_totals(p_tenant uuid, p_from date, p_to date)
returns table (code text, name text, type account_type, system_key text, debit numeric, credit numeric)
language sql stable security invoker set search_path = public as $$
  select a.code, a.name, a.type, a.system_key, sum(l.debit), sum(l.credit)
    from journal_lines l
    join journal_entries j on j.id = l.entry_id
    join accounts a on a.id = l.account_id
   where l.tenant_id = p_tenant and j.entry_date between p_from and p_to
   group by a.code, a.name, a.type, a.system_key
   order by a.code;
$$;
grant execute on function account_totals(uuid, date, date) to authenticated;
