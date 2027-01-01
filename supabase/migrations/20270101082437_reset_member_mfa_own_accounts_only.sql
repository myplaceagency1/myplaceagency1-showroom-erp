-- إلغاء التحقق بخطوتين: لحساب أنشأه المعرض نفسه وليس عضوًا في معرض آخر، أو بواسطة أدمن المنصة
create or replace function public.reset_member_mfa(p_tenant uuid, p_user uuid)
returns void language plpgsql security definer set search_path to 'public', 'auth' as $function$
begin
  if not (app_can(p_tenant, 'users', 'edit') or app_is_platform_admin()) then raise exception 'غير مسموح'; end if;
  if p_user = auth.uid() then raise exception 'مينفعش تلغيها لنفسك من هنا، الغيها من صفحة حسابي'; end if;
  if not exists (select 1 from memberships m where m.tenant_id = p_tenant and m.user_id = p_user) then raise exception 'الموظف ده مش في المعرض'; end if;
  if not app_is_platform_admin() then
    if not exists (select 1 from profiles where id = p_user and created_by_tenant = p_tenant)
       or exists (select 1 from memberships where user_id = p_user and tenant_id <> p_tenant) then
      raise exception 'الحساب ده مش متعمل من المعرض، فإلغاء التحقق بخطوتين يتم عن طريق إدارة المنصة';
    end if;
    if not app_is_owner(p_tenant) and exists (select 1 from memberships m join roles r on r.id = m.role_id
         where m.user_id = p_user and r.key = 'owner') then raise exception 'المالك بس اللي يقدر يعمل كده لمالك'; end if;
  end if;
  delete from auth.mfa_factors where user_id = p_user;
end $function$;
