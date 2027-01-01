import { allRows } from '@/lib/all-rows'
import { getT, tf, tm } from '@/lib/i18n'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { Badge, Card, LinkButton, Money, PageHeader, Stat, Table, Td } from '@/components/ui'
import { saleTypeLabel } from '@/lib/labels'
import { fmtDate, fmtMoney } from '@/lib/format'
import { apptKindColor, apptStatusLabel } from '@/lib/labels'
import { NavIcon } from '@/components/nav-icon'
import { Progress } from '@/components/progress'
import { ago, alertLabel, type Alert, type TargetRow } from '@/lib/crm-alerts'
import { addDays, localToUtc, todayLocal, utcToLocal } from '@/lib/tz'

export default async function Dashboard() {
  const t = await getT()
  const { supabase, tenantId, allow, user } = await getContext()
  if (!allow('dashboard')) redirect(allow('crm') ? '/crm' : '/cars')
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)

  const [stock, boxes, balances, monthSales, recent, reservations, drafts, followUps] = await Promise.all([
    allRows(() => supabase
      .from('car_profitability')
      .select('car_id, ownership, cost_in_stock, status')
      .eq('tenant_id', tenantId)
      .in('status', ['available', 'reserved', 'in_maintenance', 'draft']), ['car_id']),
    supabase.from('cash_box_balances').select('balance').eq('tenant_id', tenantId),
    allRows(() => supabase.from('party_balances').select('net_balance').eq('tenant_id', tenantId), ['party_id']),
    supabase.from('sales').select('id, car_id').eq('tenant_id', tenantId).eq('status', 'posted').gte('sale_date', monthStart),
    supabase
      .from('sales')
      .select('id, sale_date, sale_type, sale_price, car:cars!sales_tenant_id_car_id_fkey(make, model, model_year), customer:parties!sales_tenant_id_customer_party_id_fkey(name)')
      .eq('tenant_id', tenantId)
      .eq('status', 'posted')
      .order('sale_date', { ascending: false })
      .limit(6),
    supabase
      .from('reservations')
      .select('id, amount, expires_at, car:cars!reservations_tenant_id_car_id_fkey(id, make, model), party:parties!reservations_tenant_id_party_id_fkey(name)')
      .eq('tenant_id', tenantId)
      .eq('status', 'active')
      .order('expires_at', { ascending: true, nullsFirst: false })
      .limit(6),
    Promise.all([
      supabase.from('sales').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft'),
      supabase.from('payments').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft'),
      supabase.from('car_purchases').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft'),
      supabase.from('car_expenses').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft'),
    ]),
    supabase
      .from('leads')
      .select('id, name, phone, stage, next_follow_up, interest')
      .eq('tenant_id', tenantId)
      .not('stage', 'in', '(won,lost)')
      .lte('next_follow_up', new Date().toISOString().slice(0, 10))
      .order('next_follow_up')
      .limit(8),
  ])

  const stockRows = stock.data ?? []
  const owned = stockRows.filter((r) => r.ownership === 'owned')
  const stockValue = owned.reduce((a, r) => a + Number(r.cost_in_stock), 0)
  const cash = (boxes.data ?? []).reduce((a, r) => a + Number(r.balance), 0)
  const receivable = (balances.data ?? []).filter((r) => Number(r.net_balance) > 0).reduce((a, r) => a + Number(r.net_balance), 0)
  const payable = (balances.data ?? []).filter((r) => Number(r.net_balance) < 0).reduce((a, r) => a - Number(r.net_balance), 0)

  const soldIds = (monthSales.data ?? []).map((s) => s.car_id)
  const { data: soldProfit } = soldIds.length
    ? await supabase.from('car_profitability').select('profit').in('car_id', soldIds)
    : { data: [] }
  const monthProfit = (soldProfit ?? []).reduce((a, r) => a + Number(r.profit), 0)
  const draftCount = drafts.reduce((a, d) => a + (d.count ?? 0), 0)
  const day = todayLocal()
  const salesManager = allow('reports') || allow('users')
  const [{ data: tp }, { data: al }] = allow('crm')
    ? await Promise.all([supabase.rpc('sales_targets_progress', { p_tenant: tenantId }), supabase.rpc('crm_alerts', { p_tenant: tenantId })])
    : [{ data: [] }, { data: [] }]
  const targets = (tp ?? []) as TargetRow[]
  const mine = targets.find((r) => r.user_id === user.id)
  const crmAlerts = (al ?? []) as Alert[]
  const { data: todayAppts } = allow('calendar')
    ? await supabase
        .from('appointments')
        .select('id, kind, title, starts_at, status')
        .eq('tenant_id', tenantId)
        .neq('status', 'cancelled')
        .gte('starts_at', localToUtc(day).toISOString())
        .lt('starts_at', localToUtc(addDays(day, 1)).toISOString())
        .order('starts_at')
    : { data: [] }

  type Month = { month: string; sales_count: number; sales_value: number; profit: number; count_to_day: number; value_to_day: number }
  const showTrend = allow('sales')
  const showCash = allow('cash_boxes')
  const [{ data: trendData }, { data: due }] = await Promise.all([
    showTrend ? supabase.rpc('dashboard_trend', { p_tenant: tenantId, p_today: day }) : Promise.resolve({ data: null }),
    showCash ? supabase.rpc('cheques_due', { p_tenant: tenantId, p_to: addDays(day, 30) }) : Promise.resolve({ data: null }),
  ])
  const trend = (trendData ?? []) as Month[]
  const now = trend.at(-1)
  const before = trend.at(-2)
  const peak = Math.max(1, ...trend.map((m) => Number(m.sales_value)))
  const dueOf = (d: string) => Number((due as { direction: string; total: number }[] | null)?.find((x) => x.direction === d)?.total ?? 0)
  const forecast = cash + dueOf('in') - dueOf('out')

  const quick = (
    [
      ['/cars/new', 'عربية جديدة', 'car', allow('cars', 'create')],
      ['/sales/new', 'بيع عربية', 'invoice', allow('sales', 'create')],
      ['/crm/new', 'عميل محتمل جديد', 'lead', allow('crm', 'create')],
      ['/calendar/new', 'حجز ميعاد', 'calendar', allow('calendar', 'create')],
      ['/payments/new?direction=in', 'سند قبض', 'in', allow('payments', 'create')],
      ['/payments/new?direction=out&kind=expense', 'سند صرف مصروف', 'out', allow('payments', 'create')],
      ['/calculator', 'حاسبة التقسيط', 'calc', true],
    ] as [string, string, string, boolean][]
  ).filter(([, , , ok]) => ok)

  return (
    <>
      <PageHeader title={t('لوحة التحكم')} subtitle={tf(t, 'النهارده {0}', fmtDate(day))} />

      {/* على الموبايل الإجراءات أول حاجة، زي سيستم الوكالة */}
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:hidden">
        {quick.map(([href, label, icon]) => (
          <Link key={href} href={href} className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-gray-200 bg-white px-4 text-sm font-semibold">
            <NavIcon name={icon} className="h-[18px] w-[18px] text-brand-700" />
            {t(label)}
          </Link>
        ))}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5 max-xl:[&>*:last-child]:col-span-2">
        <Stat lead href={allow('cash_boxes') ? '/cash-boxes' : undefined} label={t('النقدية في الخزن والبنوك')} value={fmtMoney(cash)} />
        <Stat
          icon="car"
          tone="blue"
          href={allow('cars') ? '/cars' : undefined}
          label={t('عربيات في المخزون')}
          value={stockRows.length}
          hint={tf(t, '{0} ملك المعرض بتكلفة {1} · {2} أمانة', owned.length, fmtMoney(stockValue), stockRows.length - owned.length)}
        />
        <Stat
          icon="contacts"
          tone="amber"
          href={allow('parties') ? '/parties' : undefined}
          label={t('لينا عند الأطراف')}
          value={fmtMoney(receivable)}
          hint={tf(t, 'وعلينا للأطراف {0}', fmtMoney(payable))}
        />
        <Stat
          icon="tag"
          tone="red"
          href={allow('sales') ? '/sales' : undefined}
          label={t('مبيعات الشهر')}
          value={monthSales.data?.length ?? 0}
          hint={tf(t, 'ربح العربيات المباعة {0}', fmtMoney(monthProfit))}
        />
      </div>

      {(showTrend || showCash) && (
        <div className="mb-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          {showTrend && now && (
            <Card title={t('المبيعات آخر ١٢ شهر')}>
              <p className="mb-4 text-sm text-gray-600">
                {tf(t, 'من أول الشهر: {0} عربية بقيمة {1}', now.count_to_day, fmtMoney(now.value_to_day))}
                {before && <> · {tf(t, 'نفس الأيام الشهر اللي فات: {0} بقيمة {1}', before.count_to_day, fmtMoney(before.value_to_day))}</>}
              </p>
              <ol className="flex h-40 items-end gap-1.5" dir="ltr">
                {trend.map((m) => (
                  <li key={m.month} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1" title={`${m.month.slice(0, 7)}: ${m.sales_count} · ${fmtMoney(m.sales_value)}`}>
                    <span className="rounded-t bg-brand-600" style={{ height: `${Math.round((Number(m.sales_value) / peak) * 100)}%` }} />
                    <span className="text-center text-[10px] tabular-nums text-gray-500">{m.month.slice(5, 7)}</span>
                    <span className="sr-only">{`${m.sales_count} · ${fmtMoney(m.sales_value)}`}</span>
                  </li>
                ))}
              </ol>
            </Card>
          )}
          {showCash && (
            <Card title={t('توقع النقدية خلال ٣٠ يوم')}>
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-gray-500">{t('النقدية دلوقتي')}</dt>
                <dd className="text-end"><Money v={cash} /></dd>
                <dt className="text-gray-500">{t('شيكات هتتحصل')}</dt>
                <dd className="text-end"><Money v={dueOf('in')} /></dd>
                <dt className="text-gray-500">{t('شيكات هتتدفع')}</dt>
                <dd className="text-end"><Money v={-dueOf('out')} /></dd>
                <dt className="font-semibold">{t('المتوقع')}</dt>
                <dd className="text-end text-lg font-bold"><Money v={forecast} /></dd>
              </dl>
              {forecast < 0 && <p className="mt-3 text-sm font-semibold text-red-700">{t('فيه عجز متوقع: الشيكات المطلوبة أكبر من النقدية.')}</p>}
              <p className="mt-3 text-xs text-gray-500">{t('محسوب من الشيكات المفتوحة بس، من غير مصاريف أو مبيعات متوقعة.')}</p>
            </Card>
          )}
        </div>
      )}

      {allow('payments', 'post') && draftCount > 0 && (
        <Link
          href="/approvals"
          className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 transition hover:shadow-sm"
        >
          <NavIcon name="approve" className="h-6 w-6 shrink-0" />
          <span className="flex-1">
            {t('فيه')} {draftCount} {t('مستند مسودة مستني ترحيل:')} {drafts[0].count ?? 0} {t('بيع،')} {drafts[1].count ?? 0} {t('قبض وصرف،')}{' '}
            {drafts[2].count ?? 0} {t('شراء،')} {drafts[3].count ?? 0} {t('مصروف.')}
          </span>
          <span className="font-semibold">{t('افتح الموافقات')}</span>
        </Link>
      )}

      {(mine || (salesManager && targets.length > 0) || crmAlerts.length > 0) && (
        <div className="mb-6 grid gap-6 xl:grid-cols-3">
          {mine && (
            <Card title={t('هدفي النهارده')} actions={<Link href="/crm/targets" className="text-xs text-brand-700">{t('التفاصيل')}</Link>}>
              <div className="space-y-4">
                <Progress label={t('مكالمات')} done={mine.calls_done} target={mine.calls_target} />
                <Progress label={t('زيارات وتجارب')} done={mine.visits_done} target={mine.visits_target} />
                <Progress label={t('مبيعات الشهر')} done={mine.won_done} target={mine.won_target} />
              </div>
            </Card>
          )}
          {salesManager && targets.length > 0 && (
            <Card title={t('ترتيب الفريق النهارده')} actions={<Link href="/crm/activity" className="text-xs text-brand-700">{t('نشاط الفريق')}</Link>}>
              <ol className="space-y-3">
                {targets.slice(0, 5).map((r, i) => (
                  <li key={r.user_id} className="flex items-center gap-3 text-sm">
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${i === 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>{i + 1}</span>
                    <span className="w-28 truncate font-medium">{r.full_name}</span>
                    <span className="flex-1">
                      <Progress done={r.calls_done} target={r.calls_target} />
                    </span>
                    <span className="w-14 text-end text-xs tabular-nums text-gray-600">
                      {r.calls_done}/{r.calls_target}
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          )}
          {crmAlerts.length > 0 && (
            <Card title={tf(t, 'تنبيهات العملاء ({0})', crmAlerts.length)} actions={<Link href="/crm/targets#alerts" className="text-xs text-brand-700">{t('الكل')}</Link>}>
              <ul className="space-y-2 text-sm">
                {crmAlerts.slice(0, 5).map((a, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.kind === 'new_uncontacted' ? 'bg-red-500' : a.kind === 'stale_interested' ? 'bg-amber-500' : 'bg-gray-400'}`} />
                    <span>
                      {a.kind === 'many_overdue' ? (
                        <>
                          {a.user_name}: {tf(t, '{0} متابعة متأخرة', a.n ?? 0)}
                        </>
                      ) : (
                        <>
                          <Link href={`/crm/${a.lead_id}`} className="font-medium text-brand-700 hover:underline">
                            {a.lead_name}
                          </Link>{' '}
                          <span className="text-gray-500">
                            · {t(alertLabel[a.kind])} · {t('من')} {ago(a.since, t)}
                          </span>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      <div className="mb-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        {allow('calendar') ? (
          <Card title={t('جدول النهارده')} actions={<Link href="/calendar" className="text-xs text-brand-700">{t('عرض التقويم')}</Link>}>
            {todayAppts?.length ? (
              <ol className="space-y-2">
                {todayAppts.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/calendar/${a.id}`}
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition hover:shadow-sm ${apptKindColor[a.kind] ?? apptKindColor.other} ${
                        a.status !== 'scheduled' ? 'opacity-60' : ''
                      }`}
                    >
                      <span dir="ltr" className="w-12 shrink-0 font-bold tabular-nums">
                        {utcToLocal(a.starts_at).time}
                      </span>
                      <span className="flex-1 truncate font-medium">{a.title}</span>
                      <span className="text-xs opacity-80">{tm(t, apptStatusLabel)[a.status]}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="py-8 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-gray-100 text-gray-500">
                  <NavIcon name="calendar" className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm text-gray-600">{t('مفيش مواعيد النهارده')}</p>
                {allow('calendar', 'create') && (
                  <LinkButton href="/calendar/new" className="mt-4">
                    {t('+ ميعاد جديد')}
                  </LinkButton>
                )}
              </div>
            )}
          </Card>
        ) : (
          <div />
        )}

        <Card title={t('إجراءات سريعة')} className="hidden lg:block">
          <div className="grid grid-cols-2 gap-3">
            {quick
              .map(([href, label, icon]) => (
                <Link
                  key={href}
                  href={href}
                  className="group flex flex-col items-center gap-2 rounded-xl border border-gray-200 px-3 py-4 text-center text-sm font-medium transition hover:-translate-y-0.5 hover:border-brand-600 hover:text-brand-700"
                >
                  <NavIcon name={icon} className="h-6 w-6 text-gray-500 transition group-hover:text-brand-700" />
                  {t(label)}
                </Link>
              ))}
          </div>
        </Card>
      </div>

      {!!followUps.data?.length && (
        <Card title={tf(t, 'متابعات مستحقة ({0})', followUps.data.length)} className="mb-6" actions={<Link href="/crm" className="text-xs text-brand-700">{t('إدارة العملاء')}</Link>}>
          <ul className="divide-y divide-gray-100 text-sm">
            {followUps.data.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <Link href={`/crm/${l.id}`} className="font-semibold text-brand-700">
                    {l.name}
                  </Link>
                  {l.interest && <span className="text-gray-500"> · {l.interest}</span>}
                </span>
                <span className="flex items-center gap-3">
                  {l.phone && (
                    <a href={`tel:${l.phone}`} dir="ltr" className="text-gray-600">
                      {l.phone}
                    </a>
                  )}
                  <Badge tone={l.next_follow_up < new Date().toISOString().slice(0, 10) ? 'red' : 'amber'}>{fmtDate(l.next_follow_up)}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={t('آخر المبيعات')} actions={<Link href="/sales" className="text-xs text-brand-700">{t('الكل')}</Link>}>
          <Table head={[t('التاريخ'), t('العربية'), t('العميل'), t('النوع'), t('السعر')]} empty={!recent.data?.length}>
            {(recent.data ?? []).map((s) => {
              const car = s.car as unknown as { make: string; model: string; model_year: number | null }
              return (
                <tr key={s.id}>
                  <Td>
                    <Link href={`/sales/${s.id}`} className="text-brand-700">
                      {fmtDate(s.sale_date)}
                    </Link>
                  </Td>
                  <Td>
                    {car.make} {car.model} {car.model_year ?? ''}
                  </Td>
                  <Td>{(s.customer as unknown as { name: string }).name}</Td>
                  <Td>{t(saleTypeLabel[s.sale_type])}</Td>
                  <Td>
                    <Money v={s.sale_price} />
                  </Td>
                </tr>
              )
            })}
          </Table>
        </Card>
        <Card title={t('الحجوزات النشطة')}>
          <Table head={[t('العربية'), t('العميل'), t('العربون'), t('لحد')]} empty={!reservations.data?.length}>
            {(reservations.data ?? []).map((r) => {
              const car = r.car as unknown as { id: string; make: string; model: string }
              const expired = r.expires_at && r.expires_at < new Date().toISOString()
              return (
                <tr key={r.id}>
                  <Td>
                    <Link href={`/cars/${car.id}`} className="text-brand-700">
                      {car.make} {car.model}
                    </Link>
                  </Td>
                  <Td>{(r.party as unknown as { name: string }).name}</Td>
                  <Td>
                    <Money v={r.amount} />
                  </Td>
                  <Td>{expired ? <Badge tone="red">{t('انتهى')} {fmtDate(r.expires_at)}</Badge> : fmtDate(r.expires_at)}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      </div>
    </>
  )
}
