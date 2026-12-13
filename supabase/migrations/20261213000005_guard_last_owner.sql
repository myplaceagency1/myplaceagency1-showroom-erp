-- المعرض لازم يفضل فيه مالك واحد نشط على الأقل
create or replace function app_guard_last_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare t uuid := coalesce(old.tenant_id, new.tenant_id);
begin
  if old.role = 'owner' and old.is_active
     and (tg_op = 'DELETE' or new.role <> 'owner' or not new.is_active)
     and not exists (select 1 from memberships m
                     where m.tenant_id = t and m.role = 'owner' and m.is_active and m.user_id <> old.user_id) then
    raise exception 'لازم يفضل في المعرض مالك واحد على الأقل. ضيف مالك تاني الأول';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function app_guard_last_owner() from anon, public, authenticated;

create trigger memberships_guard_last_owner
  before update or delete on memberships
  for each row execute function app_guard_last_owner();
