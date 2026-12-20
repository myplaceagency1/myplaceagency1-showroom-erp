-- =====================================================================
-- كلمة السر اللي المعرض بيكتبها للموظف مؤقتة: أول ما يدخل لازم يغيّرها بنفسه
-- (قبل كده المالك أو المدير كان يفضل عارف كلمة سر الموظف).
-- create_employee و reset_employee_password بيعلّموا الحساب must_change_password،
-- والـ middleware بيودّي الموظف لصفحة "حسابي" لحد ما يغيّرها، وتغييرها بيشيل العلامة.
-- =====================================================================

create or replace function create_employee(p_tenant uuid, p_email text, p_password text, p_full_name text,
                                           p_role uuid, p_branch uuid default null, p_title text default null,
                                           p_department text default null, p_phone text default null,
                                           p_username text default null, p_manager uuid default null)
returns uuid language plpgsql security definer set search_path = public, auth, extensions as $$
declare u uuid := gen_random_uuid(); em text := lower(trim(p_email));
begin
  if not app_can(p_tenant, 'users', 'edit') then raise exception 'غير مسموح'; end if;
  if not exists (select 1 from roles where id = p_role and tenant_id = p_tenant) then raise exception 'الدور غير موجود'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'كلمة السر لازم تكون 8 حروف على الأقل'; end if;
  if exists (select 1 from auth.users where lower(email) = em) then
    raise exception 'الإيميل ده عنده حساب بالفعل؛ استخدم إضافة موظف موجود';
  end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', em,
          crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_full_name, 'must_change_password', true),
          now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), u, u::text,
          jsonb_build_object('sub', u::text, 'email', em, 'email_verified', true), 'email', now(), now());

  update profiles set full_name = coalesce(p_full_name, full_name), phone = p_phone,
                      username = nullif(lower(trim(p_username)), ''), created_by_tenant = p_tenant
   where id = u;
  insert into memberships (tenant_id, user_id, role_id, branch_id, title, department, manager_user_id)
  values (p_tenant, u, p_role, p_branch, p_title, p_department, p_manager);
  return u;
end $$;

create or replace function reset_employee_password(p_tenant uuid, p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if not app_can(p_tenant, 'users', 'edit') then raise exception 'غير مسموح'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'كلمة السر لازم تكون 8 حروف على الأقل'; end if;
  if not exists (select 1 from profiles where id = p_user and created_by_tenant = p_tenant)
     or exists (select 1 from memberships where user_id = p_user and tenant_id <> p_tenant) then
    raise exception 'كلمة السر بيغيرها صاحب الحساب بنفسه، لأن الحساب ده مش متعمل من المعرض';
  end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now(),
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"must_change_password": true}'::jsonb
   where id = p_user;
end $$;

grant execute on function create_employee(uuid, text, text, text, uuid, uuid, text, text, text, text, uuid) to authenticated;
grant execute on function reset_employee_password(uuid, uuid, text) to authenticated;
