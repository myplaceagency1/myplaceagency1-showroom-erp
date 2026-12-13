-- =====================================================================
-- نتيجة المكالمة واهتمام العميل، وتقرير نشاط فريق المبيعات
-- =====================================================================

alter table lead_activities
  add column result   text check (result in ('answered','no_answer','busy','wrong_number')),
  add column interest text check (interest in ('very_interested','interested','thinking','not_interested'));
create index lead_activities_by_user_idx on lead_activities (tenant_id, created_by, at);

alter table leads
  add column interest_level   text check (interest_level in ('very_interested','interested','thinking','not_interested')),
  add column first_contact_at timestamptz,
  add column last_contact_at  timestamptz;

-- أي تواصل حقيقي بيحدث آخر تواصل واهتمام العميل
create or replace function app_after_lead_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare contacted boolean := new.kind <> 'note' and (new.kind <> 'call' or coalesce(new.result, 'answered') = 'answered');
begin
  update leads set
    interest_level   = coalesce(new.interest, interest_level),
    first_contact_at = case when contacted then coalesce(first_contact_at, new.at) else first_contact_at end,
    last_contact_at  = case when contacted then greatest(coalesce(last_contact_at, new.at), new.at) else last_contact_at end
  where id = new.lead_id and tenant_id = new.tenant_id;
  return new;
end $$;
revoke execute on function app_after_lead_activity() from anon, public, authenticated;
create trigger lead_activities_after after insert on lead_activities
  for each row execute function app_after_lead_activity();

-- العملاء القدام: آخر تواصل من سجل المتابعات
update leads l set
  first_contact_at = a.first_at,
  last_contact_at  = a.last_at
from (select lead_id, min(at) first_at, max(at) last_at from lead_activities where kind <> 'note' group by lead_id) a
where a.lead_id = l.id;

/**
 * نشاط كل موظف في فترة (أيام بتوقيت القاهرة).
 * اللي عنده صلاحية التقارير أو تعديل الموظفين بيشوف الكل، وغيره بيشوف نفسه بس.
 */
create or replace function sales_activity_report(p_tenant uuid, p_from date, p_to date)
returns table (
  user_id uuid, full_name text,
  calls int, calls_answered int, whatsapp int, visits int, test_drives int, offers int,
  leads_touched int, new_assigned int, open_leads int,
  very_interested int, interested int, thinking int, not_interested int,
  followups_due int, overdue int, won int, lost int, avg_first_response_min int
)
language sql stable security definer set search_path = public as $$
  with lim as (
    select (p_from::timestamp at time zone 'Africa/Cairo') as t0,
           ((p_to + 1)::timestamp at time zone 'Africa/Cairo') as t1,
           (now() at time zone 'Africa/Cairo')::date as today,
           app_can(p_tenant, 'reports', 'view') or app_can(p_tenant, 'users', 'view') as see_all
  ),
  staff as (
    select m.user_id, coalesce(nullif(p.full_name, ''), 'موظف') full_name
      from memberships m left join profiles p on p.id = m.user_id, lim
     where m.tenant_id = p_tenant and m.status = 'active' and app_can(p_tenant, 'crm', 'view')
       and (lim.see_all or m.user_id = auth.uid())
  ),
  acts as (
    select a.* from lead_activities a, lim
     where a.tenant_id = p_tenant and a.at >= lim.t0 and a.at < lim.t1
  ),
  -- آخر اهتمام سجله كل موظف لكل عميل في الفترة
  last_interest as (
    select distinct on (created_by, lead_id) created_by, lead_id, interest
      from acts where interest is not null
     order by created_by, lead_id, at desc
  )
  select s.user_id, s.full_name,
    (select count(*) from acts a where a.created_by = s.user_id and a.kind = 'call')::int,
    (select count(*) from acts a where a.created_by = s.user_id and a.kind = 'call' and coalesce(a.result, 'answered') = 'answered')::int,
    (select count(*) from acts a where a.created_by = s.user_id and a.kind = 'whatsapp')::int,
    (select count(*) from acts a where a.created_by = s.user_id and a.kind = 'visit')::int,
    (select count(*) from acts a where a.created_by = s.user_id and a.kind = 'test_drive')::int,
    (select count(*) from acts a where a.created_by = s.user_id and a.kind = 'offer')::int,
    (select count(distinct a.lead_id) from acts a where a.created_by = s.user_id and a.kind <> 'note')::int,
    (select count(*) from leads l, lim where l.tenant_id = p_tenant and l.assigned_to = s.user_id and l.created_at >= lim.t0 and l.created_at < lim.t1)::int,
    (select count(*) from leads l where l.tenant_id = p_tenant and l.assigned_to = s.user_id and l.stage not in ('won','lost'))::int,
    (select count(*) from last_interest i where i.created_by = s.user_id and i.interest = 'very_interested')::int,
    (select count(*) from last_interest i where i.created_by = s.user_id and i.interest = 'interested')::int,
    (select count(*) from last_interest i where i.created_by = s.user_id and i.interest = 'thinking')::int,
    (select count(*) from last_interest i where i.created_by = s.user_id and i.interest = 'not_interested')::int,
    (select count(*) from leads l, lim where l.tenant_id = p_tenant and l.assigned_to = s.user_id and l.stage not in ('won','lost') and l.next_follow_up <= lim.today)::int,
    (select count(*) from leads l, lim where l.tenant_id = p_tenant and l.assigned_to = s.user_id and l.stage not in ('won','lost') and l.next_follow_up < lim.today)::int,
    (select count(*) from leads l, lim where l.tenant_id = p_tenant and l.assigned_to = s.user_id and l.stage = 'won' and l.updated_at >= lim.t0 and l.updated_at < lim.t1)::int,
    (select count(*) from leads l, lim where l.tenant_id = p_tenant and l.assigned_to = s.user_id and l.stage = 'lost' and l.updated_at >= lim.t0 and l.updated_at < lim.t1)::int,
    (select round(avg(extract(epoch from (l.first_contact_at - l.created_at)) / 60))::int
       from leads l, lim
      where l.tenant_id = p_tenant and l.assigned_to = s.user_id and l.first_contact_at is not null
        and l.created_at >= lim.t0 and l.created_at < lim.t1)
  from staff s
  order by 3 desc, 2;
$$;
revoke execute on function sales_activity_report(uuid, date, date) from anon, public;
grant execute on function sales_activity_report(uuid, date, date) to authenticated;
