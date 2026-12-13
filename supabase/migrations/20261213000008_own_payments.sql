-- الموظف يشوف الحركات اللي هو سجلها حتى لو ما عندوش صلاحية عرض الخزنة
drop policy payments_read on payments;
create policy payments_read on payments for select to authenticated
  using (app_can(tenant_id, 'payments', 'view') or created_by = auth.uid());

-- موظف المبيعات يقدر يسجل تحصيل، والمحاسب يأكد الاستلام
update roles set permissions = jsonb_set(permissions, '{payments}', '["create"]')
 where key = 'sales' and not (permissions ? 'payments');

create or replace function app_after_roles_seed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.key in ('general_manager') and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view","create","edit","delete","post"]}';
  elsif new.key = 'accountant' and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view","create","edit","post"]}';
  elsif new.key in ('branch_manager','sales_manager') and not (new.permissions ? 'payroll') then
    new.permissions := new.permissions || '{"payroll":["view"]}';
  elsif new.key = 'sales' and not (new.permissions ? 'payments') then
    new.permissions := new.permissions || '{"payments":["create"]}';
  end if;
  return new;
end $$;
