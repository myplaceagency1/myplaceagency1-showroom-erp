-- 23: صور وأوراق العربية (bucket خاص) ومتابعة الورق.
-- المسار: <tenant>/<car>/<photo|doc>/<اسم عشوائي>. الصور يشوفها أي موظف، والأوراق للي معاه تعديل العربيات بس.

alter table public.car_files add column if not exists file_name text check (length(file_name) <= 200);
alter table public.car_files add column if not exists is_cover boolean not null default false;
create unique index if not exists car_files_one_cover on public.car_files (car_id) where is_cover;
create index if not exists car_files_car_idx on public.car_files (tenant_id, car_id);
alter table public.car_files drop constraint if exists car_files_path_matches;
alter table public.car_files add constraint car_files_path_matches check (
  storage_path like tenant_id::text || '/' || car_id::text || '/' || case when kind = 'photo' then 'photo' else 'doc' end || '/%');

drop policy if exists car_files_read on public.car_files;
create policy car_files_read on public.car_files for select to authenticated
  using (app_is_member(tenant_id) and (kind = 'photo' or app_can(tenant_id, 'cars', 'edit')));
drop policy if exists car_files_insert on public.car_files;
create policy car_files_insert on public.car_files for insert to authenticated with check (app_can(tenant_id, 'cars', 'edit'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('car-files', 'car-files', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

-- أول جزء من المسار هو المعرض؛ أي مسار مش على الشكل ده مرفوض
create or replace function public.app_file_tenant(p text) returns uuid language sql immutable set search_path = public as $$
  select case when p ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' then split_part(p, '/', 1)::uuid end;
$$;

drop policy if exists car_files_obj_read on storage.objects;
create policy car_files_obj_read on storage.objects for select to authenticated using (
  bucket_id = 'car-files' and public.mfa_ok() and app_is_member(app_file_tenant(name))
  and (split_part(name, '/', 3) = 'photo' or app_can(app_file_tenant(name), 'cars', 'edit')));
drop policy if exists car_files_obj_insert on storage.objects;
create policy car_files_obj_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'car-files' and public.mfa_ok() and app_can(app_file_tenant(name), 'cars', 'edit'));
drop policy if exists car_files_obj_delete on storage.objects;
create policy car_files_obj_delete on storage.objects for delete to authenticated using (
  bucket_id = 'car-files' and public.mfa_ok() and app_can(app_file_tenant(name), 'cars', 'delete'));

create table if not exists public.car_paperwork (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null,
  car_id     uuid not null,
  item       text not null check (item in ('license','power_of_attorney','ownership_transfer','traffic_violations','inspection')),
  status     text not null default 'pending' check (status in ('pending','in_progress','done','not_needed')),
  due_date   date,
  notes      text check (length(notes) <= 500),
  updated_at timestamptz not null default now(),
  unique (car_id, item),
  foreign key (tenant_id, car_id) references public.cars(tenant_id, id) on delete cascade
);
alter table public.car_paperwork enable row level security;
revoke all on public.car_paperwork from anon;
create policy car_paperwork_read on public.car_paperwork for select to authenticated using (app_is_member(tenant_id));
create policy car_paperwork_insert on public.car_paperwork for insert to authenticated with check (app_can(tenant_id, 'cars', 'edit'));
create policy car_paperwork_update on public.car_paperwork for update to authenticated
  using (app_can(tenant_id, 'cars', 'edit')) with check (app_can(tenant_id, 'cars', 'edit'));
create policy mfa_required on public.car_paperwork as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
create trigger car_paperwork_audit after insert or update or delete on public.car_paperwork for each row execute function app_audit();
notify pgrst, 'reload schema';
