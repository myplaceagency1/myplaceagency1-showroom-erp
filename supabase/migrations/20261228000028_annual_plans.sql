-- 28: الاشتراك السنوي: خصم لكل باقة، ونشره على صفحة الموقع من إدارة المنصة.
alter table public.plans add column if not exists annual_discount numeric(5,2) not null default 0 check (annual_discount >= 0 and annual_discount <= 90);
alter table public.plans add column if not exists annual_published boolean not null default false;

-- صفحة الموقع بتقرا الأسعار من غير تسجيل دخول
create or replace function public.public_plans() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'monthly_price', monthly_price,
    'annual_discount', annual_discount, 'annual_published', annual_published)), '[]') from plans;
$$;
revoke execute on function public.public_plans() from public;
grant execute on function public.public_plans() to anon, authenticated;
notify pgrst, 'reload schema';
