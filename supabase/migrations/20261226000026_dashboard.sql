-- 26: اتجاه المبيعات ١٢ شهر، ومقارنة الشهر، وتوقع النقدية. بصلاحيات المستخدم نفسه (RLS).
create or replace function public.dashboard_trend(p_tenant uuid, p_today date)
returns table (month date, sales_count int, sales_value numeric, profit numeric, count_to_day int, value_to_day numeric)
language sql stable set search_path = public as $$
  with months as (
    select (date_trunc('month', p_today) - make_interval(months => n))::date as m from generate_series(0, 11) n
  ), s as (
    select x.sale_date, x.sale_price, coalesce(p.profit, 0) as profit
      from sales x left join car_profitability p on p.car_id = x.car_id and p.tenant_id = x.tenant_id
     where x.tenant_id = p_tenant and x.status = 'posted'
       and x.sale_date >= (date_trunc('month', p_today) - interval '11 months')::date and x.sale_date <= p_today
  )
  select months.m, count(s.sale_date)::int, coalesce(sum(s.sale_price), 0), coalesce(sum(s.profit), 0),
         count(s.sale_date) filter (where extract(day from s.sale_date) <= extract(day from p_today))::int,
         coalesce(sum(s.sale_price) filter (where extract(day from s.sale_date) <= extract(day from p_today)), 0)
    from months left join s on date_trunc('month', s.sale_date) = months.m
   group by months.m order by months.m;
$$;

-- الشيكات المفتوحة المستحقة لحد p_to (المتأخرة داخلة)
create or replace function public.cheques_due(p_tenant uuid, p_to date)
returns table (direction text, total numeric, n int)
language sql stable set search_path = public as $$
  select c.direction, sum(c.amount), count(*)::int from cheques c
   where c.tenant_id = p_tenant and c.status = 'pending' and c.due_date <= p_to group by c.direction;
$$;

do $$
declare f text;
begin
  foreach f in array array['dashboard_trend(uuid,date)','cheques_due(uuid,date)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
