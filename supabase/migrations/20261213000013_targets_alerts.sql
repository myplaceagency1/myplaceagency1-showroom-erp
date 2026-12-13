-- =====================================================================
-- أهداف البياعين اليومية وتنبيهات المدير
-- =====================================================================

-- إعدادات إدارة العملاء لكل معرض: الأهداف الافتراضية وحدود التنبيهات
create table crm_settings (
  tenant_id            uuid primary key references tenants(id) on delete cascade,
  daily_calls          int not null default 30 check (daily_calls >= 0),
  daily_visits         int not null default 3 check (daily_visits >= 0),
  monthly_won          int not null default 4 check (monthly_won >= 0),
  new_lead_alert_hours int not null default 2 check (new_lead_alert_hours between 1 and 168),
  stale_interest_days  int not null default 7 check (stale_interest_days between 1 and 90),
  overdue_alert_count  int not null default 5 check (overdue_alert_count between 1 and 500),
  updated_at           timestamptz not null default now()
);

-- هدف مخصص لموظف بعينه (لو مش موجود بيتطبق الافتراضي)
create table sales_targets (
  tenant_id    uuid not null references tenants(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  daily_calls  int check (daily_calls >= 0),
  daily_visits int check (daily_visits >= 0),
  monthly_won  int check (monthly_won >= 0),
  updated_at   timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

-- مين يقدر يحدد الأهداف ويشوف تنبيهات الفريق كله
create or replace function app_is_sales_manager(p_tenant uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app_can(p_tenant, 'reports', 'view') or app_can(p_tenant, 'users', 'view');
$$;
revoke execute on function app_is_sales_manager(uuid) from anon, public;
grant execute on function app_is_sales_manager(uuid) to authenticated;

alter table crm_settings enable row level security;
alter table sales_targets enable row level security;
create policy crm_settings_read on crm_settings for select to authenticated using (app_can(tenant_id, 'crm', 'view'));
create policy crm_settings_write on crm_settings for all to authenticated
  using (app_is_sales_manager(tenant_id)) with check (app_is_sales_manager(tenant_id));
create policy sales_targets_read on sales_targets for select to authenticated
  using (app_is_sales_manager(tenant_id) or user_id = auth.uid());
create policy sales_targets_write on sales_targets for all to authenticated
  using (app_is_sales_manager(tenant_id)) with check (app_is_sales_manager(tenant_id));

/** هدف كل موظف وإنجازه (النهارده للمكالمات والزيارات، والشهر للبيع) */
create or replace function sales_targets_progress(p_tenant uuid)
returns table (user_id uuid, full_name text, calls_target int, calls_done int, visits_target int, visits_done int,
               won_target int, won_done int)
language sql stable security definer set search_path = public as $$
  with d as (
    select (now() at time zone 'Africa/Cairo')::date as today,
           coalesce(s.daily_calls, 30) dc, coalesce(s.daily_visits, 3) dv, coalesce(s.monthly_won, 4) mw
      from (select 1) x left join crm_settings s on s.tenant_id = p_tenant
  ), b as (
    select d.*, (d.today::timestamp at time zone 'Africa/Cairo') t0,
           (date_trunc('month', d.today)::timestamp at time zone 'Africa/Cairo') m0
      from d
  )
  select m.user_id, coalesce(nullif(p.full_name, ''), 'موظف'),
    coalesce(st.daily_calls, b.dc),
    (select count(*) from lead_activities a where a.tenant_id = p_tenant and a.created_by = m.user_id and a.kind = 'call' and a.at >= b.t0)::int,
    coalesce(st.daily_visits, b.dv),
    (select count(*) from lead_activities a where a.tenant_id = p_tenant and a.created_by = m.user_id and a.kind in ('visit','test_drive') and a.at >= b.t0)::int,
    coalesce(st.monthly_won, b.mw),
    (select count(*) from leads l where l.tenant_id = p_tenant and l.assigned_to = m.user_id and l.stage = 'won' and l.updated_at >= b.m0)::int
  from memberships m
  join roles r on r.id = m.role_id
  left join profiles p on p.id = m.user_id
  left join sales_targets st on st.tenant_id = p_tenant and st.user_id = m.user_id
  cross join b
  where m.tenant_id = p_tenant and m.status = 'active' and app_can(p_tenant, 'crm', 'view')
    -- اللي دوره فيه إدارة العملاء، أو أي حد (زي المالك) عنده عملاء أو مكالمات الشهر ده
    and (r.permissions ? 'crm'
         or exists (select 1 from leads l where l.tenant_id = p_tenant and l.assigned_to = m.user_id and l.stage not in ('won','lost'))
         or exists (select 1 from lead_activities a where a.tenant_id = p_tenant and a.created_by = m.user_id and a.at >= b.m0))
    and (app_is_sales_manager(p_tenant) or m.user_id = auth.uid())
  order by 4 desc, 2;
$$;

/** تنبيهات: عملاء جداد ماحدش كلمهم، مهتمين اتسابوا، وبياعين متابعاتهم متأخرة كتير */
create or replace function crm_alerts(p_tenant uuid)
returns table (kind text, lead_id uuid, lead_name text, user_id uuid, user_name text, since timestamptz, n int)
language sql stable security definer set search_path = public as $$
  with s as (
    select coalesce(c.new_lead_alert_hours, 2) h, coalesce(c.stale_interest_days, 7) dd, coalesce(c.overdue_alert_count, 5) oc,
           app_is_sales_manager(p_tenant) mgr, (now() at time zone 'Africa/Cairo')::date today
      from (select 1) x left join crm_settings c on c.tenant_id = p_tenant
  ), names as (
    select m.user_id, coalesce(nullif(p.full_name, ''), 'موظف') nm
      from memberships m left join profiles p on p.id = m.user_id where m.tenant_id = p_tenant
  )
  select * from (
    select 'new_uncontacted'::text, l.id, l.name, l.assigned_to, nm.nm, l.created_at, null::int
      from leads l cross join s left join names nm on nm.user_id = l.assigned_to
     where l.tenant_id = p_tenant and l.stage = 'new' and l.first_contact_at is null
       and l.created_at < now() - make_interval(hours => s.h)
       and (s.mgr or l.assigned_to = auth.uid())
    union all
    select 'stale_interested', l.id, l.name, l.assigned_to, nm.nm, coalesce(l.last_contact_at, l.created_at), null
      from leads l cross join s left join names nm on nm.user_id = l.assigned_to
     where l.tenant_id = p_tenant and l.stage not in ('won','lost')
       and l.interest_level in ('very_interested','interested')
       and coalesce(l.last_contact_at, l.created_at) < now() - make_interval(days => s.dd)
       and (s.mgr or l.assigned_to = auth.uid())
    union all
    select 'many_overdue', null, null, l.assigned_to, nm.nm, min(l.next_follow_up)::timestamptz, count(*)::int
      from leads l cross join s left join names nm on nm.user_id = l.assigned_to
     where l.tenant_id = p_tenant and l.stage not in ('won','lost') and l.next_follow_up < s.today and l.assigned_to is not null
       and s.mgr
     group by l.assigned_to, nm.nm, s.oc
    having count(*) >= s.oc
  ) x
  where app_can(p_tenant, 'crm', 'view')
  order by 6
  limit 100;
$$;

revoke execute on function sales_targets_progress(uuid) from anon, public;
revoke execute on function crm_alerts(uuid) from anon, public;
grant execute on function sales_targets_progress(uuid) to authenticated;
grant execute on function crm_alerts(uuid) to authenticated;
