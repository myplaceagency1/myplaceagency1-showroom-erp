-- 27: المهام والحضور والإجازات ودردشة الفريق، وتنبيه العميل المكرر.

create or replace function public.team_members(p_tenant uuid)
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(nullif(p.full_name, ''), p.username, '—')
    from memberships m join profiles p on p.id = m.user_id
   where m.tenant_id = p_tenant and m.status = 'active' and app_is_member(p_tenant)
   order by 2;
$$;

-- الكتابة محتاجة اشتراك مفتوح
create or replace function public.app_can_work(t uuid) returns boolean
language sql stable security definer set search_path = public as $$ select app_is_member(t) and app_tenant_open(t) $$;

create or replace function public.app_has_member(t uuid, u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app_is_member(t) and exists (select 1 from memberships where tenant_id = t and user_id = u and status = 'active');
$$;

-- ===== المهام =====
create table public.tasks (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  title      text not null check (length(title) between 1 and 200),
  details    text check (length(details) <= 2000),
  assignee   uuid not null,
  due_date   date,
  status     text not null default 'todo' check (status in ('todo','doing','done')),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index tasks_tenant_idx on public.tasks (tenant_id, status, due_date);
alter table public.tasks enable row level security;
revoke all on public.tasks from anon;
create policy tasks_read on public.tasks for select to authenticated using (
  app_is_member(tenant_id) and (assignee = auth.uid() or created_by = auth.uid() or app_can(tenant_id, 'users', 'view')));
create policy tasks_insert on public.tasks for insert to authenticated with check (
  app_can_work(tenant_id) and created_by = auth.uid() and app_has_member(tenant_id, assignee));
create policy tasks_update on public.tasks for update to authenticated
  using (app_can_work(tenant_id) and (assignee = auth.uid() or created_by = auth.uid() or app_can(tenant_id, 'users', 'edit')))
  with check (app_can_work(tenant_id) and app_has_member(tenant_id, assignee));
create policy tasks_delete on public.tasks for delete to authenticated using (
  app_can_work(tenant_id) and (created_by = auth.uid() or app_can(tenant_id, 'users', 'edit')));

-- ===== الحضور (الوقت من السيرفر بس) =====
create table public.attendance (
  id        uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id   uuid not null,
  day       date not null,
  check_in  timestamptz not null default now(),
  check_out timestamptz,
  unique (tenant_id, user_id, day)
);
alter table public.attendance enable row level security;
revoke all on public.attendance from anon;
create policy attendance_read on public.attendance for select to authenticated using (
  app_is_member(tenant_id) and (user_id = auth.uid() or app_can(tenant_id, 'users', 'view')));

create or replace function public.punch(p_tenant uuid) returns text
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Africa/Cairo')::date; r attendance;
begin
  if not app_can_work(p_tenant) then raise exception 'غير مسموح'; end if;
  insert into attendance (tenant_id, user_id, day) values (p_tenant, auth.uid(), today) on conflict do nothing;
  if found then return 'in'; end if;
  select * into r from attendance where tenant_id = p_tenant and user_id = auth.uid() and day = today for update;
  if r.check_out is not null then raise exception 'سجلت حضور وانصراف النهارده خلاص'; end if;
  update attendance set check_out = now() where id = r.id;
  return 'out';
end $$;

-- ===== الإجازات =====
create table public.leave_requests (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  user_id       uuid not null default auth.uid(),
  kind          text not null default 'annual' check (kind in ('annual','sick','casual','unpaid')),
  from_date     date not null,
  to_date       date not null,
  reason        text check (length(reason) <= 500),
  status        text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  decision_note text check (length(decision_note) <= 500),
  decided_by    uuid,
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  check (to_date >= from_date and to_date - from_date < 366)
);
alter table public.leave_requests enable row level security;
revoke all on public.leave_requests from anon;
create policy leave_read on public.leave_requests for select to authenticated using (
  app_is_member(tenant_id) and (user_id = auth.uid() or app_can(tenant_id, 'users', 'view')));
create policy leave_insert on public.leave_requests for insert to authenticated with check (
  app_can_work(tenant_id) and user_id = auth.uid() and status = 'pending' and decided_by is null);

create or replace function public.decide_leave(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r leave_requests;
begin
  select * into r from leave_requests where id = p_id for update;
  if not found or not app_can_work(r.tenant_id) then raise exception 'الطلب مش موجود'; end if;
  if r.status <> 'pending' then raise exception 'الطلب اتقرر فيه قبل كده'; end if;
  if p_status = 'cancelled' then
    if r.user_id <> auth.uid() then raise exception 'غير مسموح'; end if;
  else
    if not app_can(r.tenant_id, 'users', 'edit') then raise exception 'الموافقة على الإجازات محتاجة صلاحية تعديل الموظفين'; end if;
    if r.user_id = auth.uid() and not exists (select 1 from memberships m join roles x on x.id = m.role_id where m.tenant_id = r.tenant_id and m.user_id = auth.uid() and x.key = 'owner') then
      raise exception 'مينفعش توافق على إجازتك بنفسك';
    end if;
    if p_status not in ('approved','rejected') then raise exception 'حالة غير صحيحة'; end if;
    if p_status = 'rejected' and coalesce(trim(p_note), '') = '' then raise exception 'اكتب سبب الرفض'; end if;
  end if;
  update leave_requests set status = p_status, decision_note = nullif(trim(p_note), ''), decided_by = auth.uid(), decided_at = now() where id = p_id;
end $$;

-- ===== دردشة الفريق =====
create table public.team_messages (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  sender     uuid not null default auth.uid(),
  body       text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index team_messages_idx on public.team_messages (tenant_id, created_at desc);
alter table public.team_messages enable row level security;
revoke all on public.team_messages from anon;
create policy team_messages_read on public.team_messages for select to authenticated using (app_is_member(tenant_id));
create policy team_messages_insert on public.team_messages for insert to authenticated with check (app_can_work(tenant_id) and sender = auth.uid());

do $$
declare t text; f text;
begin
  foreach t in array array['tasks','attendance','leave_requests','team_messages'] loop
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
  foreach t in array array['tasks','attendance','leave_requests'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function app_audit()', t || '_audit', t);
  end loop;
end $$;

-- ===== العميل المكرر =====
-- آخر ١٠ أرقام علشان 010… و +2010… يبقوا نفس الرقم. بيرجّع نوع التكرار بس من غير بيانات.
create or replace function public.phone_exists(p_tenant uuid, p_phone text) returns text
language sql stable security definer set search_path = public as $$
  with k as (select right(regexp_replace(translate(p_phone, '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'), 10) as d)
  select case
    when not app_can(p_tenant, 'crm', 'create') or length(k.d) < 8 then null
    when exists (select 1 from leads l where l.tenant_id = p_tenant and right(regexp_replace(translate(coalesce(l.phone,''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'), 10) = k.d) then 'lead'
    when exists (select 1 from parties x where x.tenant_id = p_tenant and right(regexp_replace(translate(coalesce(x.phone,''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'), 10) = k.d) then 'party'
  end from k;
$$;

do $$
declare f text;
begin
  foreach f in array array['team_members(uuid)','app_can_work(uuid)','app_has_member(uuid,uuid)','punch(uuid)','decide_leave(uuid,text,text)','phone_exists(uuid,text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
