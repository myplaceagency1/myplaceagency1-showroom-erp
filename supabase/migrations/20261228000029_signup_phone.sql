-- 29: رقم تليفون اللي بيعمل حساب تجربة يتحفظ في البروفايل، ويظهر لأدمن المنصة.
create or replace function public.app_on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), nullif(left(new.raw_user_meta_data->>'phone', 40), ''))
  on conflict (id) do nothing;
  return new;
end $$;
