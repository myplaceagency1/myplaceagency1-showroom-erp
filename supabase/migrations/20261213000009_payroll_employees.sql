-- قائمة الموظفين لشاشة المرتبات (لأصحاب صلاحية المرتبات حتى من غير صلاحية إدارة المستخدمين)
create or replace function payroll_employees(p_tenant uuid)
returns table (user_id uuid, full_name text, role_name_ar text, role_name_en text, title text,
               base_salary numeric, commission_type text, commission_value numeric, party_id uuid)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(nullif(p.full_name, ''), 'موظف'), r.name_ar, r.name_en, m.title,
         coalesce(e.base_salary, 0), coalesce(e.commission_type, 'none'), coalesce(e.commission_value, 0), e.party_id
    from memberships m
    join roles r on r.id = m.role_id
    left join profiles p on p.id = m.user_id
    left join employee_pay e on e.tenant_id = m.tenant_id and e.user_id = m.user_id
   where m.tenant_id = p_tenant and m.status = 'active' and app_can(p_tenant, 'payroll', 'view')
   order by p.full_name;
$$;
revoke execute on function payroll_employees(uuid) from anon, public;
grant execute on function payroll_employees(uuid) to authenticated;
