-- موظف المبيعات يشوف العملاء المحتملين بتوعه بس (المتسجلين باسمه أو اللي هو ضافهم)،
-- واللي عنده صلاحية "يشوف عملاء الكل" في إدارة العملاء (المالك والمديرين) يشوف الكل.
-- سياسات مقيِّدة فوق السياسات الموجودة، فمفيش حاجة اتفتحت لحد ما كانش شايفها.

create or replace function app_sees_lead(t uuid, p_assigned uuid, p_created uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app_can(t, 'crm', 'all') or p_assigned = auth.uid() or p_created = auth.uid();
$$;
grant execute on function app_sees_lead(uuid, uuid, uuid) to authenticated;

drop policy if exists leads_own on leads;
create policy leads_own on leads as restrictive for all to authenticated
  using (app_sees_lead(tenant_id, assigned_to, created_by))
  with check (app_sees_lead(tenant_id, assigned_to, created_by));

-- المتابعات وطلبات العربيات بتتبع العميل المحتمل بتاعها
drop policy if exists lead_activities_own on lead_activities;
create policy lead_activities_own on lead_activities as restrictive for all to authenticated
  using (app_can(tenant_id, 'crm', 'all') or exists (select 1 from leads l where l.tenant_id = lead_activities.tenant_id and l.id = lead_activities.lead_id))
  with check (app_can(tenant_id, 'crm', 'all') or exists (select 1 from leads l where l.tenant_id = lead_activities.tenant_id and l.id = lead_activities.lead_id));

drop policy if exists car_requests_own on car_requests;
create policy car_requests_own on car_requests as restrictive for all to authenticated
  using (app_can(tenant_id, 'crm', 'all') or lead_id is null or created_by = auth.uid()
         or exists (select 1 from leads l where l.tenant_id = car_requests.tenant_id and l.id = car_requests.lead_id))
  with check (true);

-- الأدوار اللي كان عندها حذف في إدارة العملاء (المديرين) تاخد "يشوف عملاء الكل"؛ موظف المبيعات والاستقبال والتسويق لأ
update roles set permissions = jsonb_set(permissions, '{crm}', (permissions->'crm') || '["all"]'::jsonb)
 where key <> 'owner' and permissions ? 'crm' and (permissions->'crm') ? 'delete' and not (permissions->'crm') ? 'all';

-- الأدوار الجاهزة للمعارض الجديدة
do $$
declare def text;
begin
  def := pg_get_functiondef('app_seed_roles(uuid)'::regprocedure);
  def := replace(def, '"crm":["view","create","edit","delete"]', '"crm":["view","create","edit","delete","all"]');
  def := replace(def, '''["view","create","edit","delete","post"]''', '''["view","create","edit","delete","post","all"]''');
  if position('"all"' in def) = 0 then raise exception 'app_seed_roles did not match'; end if;
  execute def;
end $$;

notify pgrst, 'reload schema';
