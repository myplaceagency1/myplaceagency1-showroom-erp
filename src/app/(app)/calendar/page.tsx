import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getLang, getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Flash, LinkButton, PageHeader, inputCls, type SP } from '@/components/ui'
import { apptKindColor, apptKindLabel } from '@/lib/labels'
import { addDays, addMonths, isDay, localToUtc, monthStart, todayLocal, utcToLocal, weekStart } from '@/lib/tz'

type Ev = {
  key: string
  href: string
  day: string
  time: string | null
  end: string | null
  title: string
  sub: string | null
  color: string
  muted: boolean
}

type ApptRow = {
  id: string
  kind: string
  title: string
  starts_at: string
  ends_at: string
  status: string
  assigned_to: string | null
  leads: { name: string } | null
  parties: { name: string } | null
  cars: { make: string; model: string } | null
}

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const sp = await searchParams
  const { supabase, tenantId, allow, user } = await getContext()
  if (!allow('calendar')) redirect('/dashboard')

  const today = todayLocal()
  const view = sp.view === 'week' ? 'week' : 'month'
  const anchor = isDay(sp.d) ? sp.d : today
  const who = sp.who ?? ''
  const kind = sp.kind ?? ''

  // حدود الفترة المعروضة: الشهر بيتعرض كأسابيع كاملة من السبت للجمعة
  const from = view === 'month' ? weekStart(monthStart(anchor)) : weekStart(anchor)
  const lastOfMonth = addDays(addMonths(anchor, 1), -1)
  const to = view === 'month' ? addDays(weekStart(lastOfMonth), 7) : addDays(from, 7)
  const days: string[] = []
  for (let d = from; d < to; d = addDays(d, 1)) days.push(d)

  let q = supabase
    .from('appointments')
    .select(
      'id, kind, title, starts_at, ends_at, status, assigned_to, leads!appointments_tenant_id_lead_id_fkey(name), parties!appointments_tenant_id_party_id_fkey(name), cars!appointments_tenant_id_car_id_fkey(make, model)',
    )
    .eq('tenant_id', tenantId)
    .gte('starts_at', localToUtc(from).toISOString())
    .lt('starts_at', localToUtc(to).toISOString())
    .order('starts_at')
  if (who === 'me') q = q.eq('assigned_to', user.id)
  else if (who) q = q.eq('assigned_to', who)
  if (kind && kind !== 'follow_ups' && kind !== 'reservations') q = q.eq('kind', kind)

  const showFollowUps = allow('crm') && (!kind || kind === 'follow_ups' || kind === 'follow_up')
  const showReservations = allow('reservations') && (!kind || kind === 'reservations')

  const [{ data: appts }, { data: staff }, { data: followUps }, { data: reservations }] = await Promise.all([
    kind === 'follow_ups' || kind === 'reservations' ? Promise.resolve({ data: [] }) : q,
    supabase.rpc('calendar_staff', { p_tenant: tenantId }),
    showFollowUps
      ? (() => {
          let f = supabase
            .from('leads')
            .select('id, name, next_follow_up, assigned_to')
            .eq('tenant_id', tenantId)
            .not('stage', 'in', '(won,lost)')
            .gte('next_follow_up', from)
            .lt('next_follow_up', to)
          if (who === 'me') f = f.eq('assigned_to', user.id)
          else if (who) f = f.eq('assigned_to', who)
          return f
        })()
      : Promise.resolve({ data: [] }),
    showReservations && !who
      ? supabase
          .from('reservations')
          .select('id, car_id, expires_at, cars!reservations_tenant_id_car_id_fkey(make, model), parties!reservations_tenant_id_party_id_fkey(name)')
          .eq('tenant_id', tenantId)
          .eq('status', 'active')
          .gte('expires_at', localToUtc(from).toISOString())
          .lt('expires_at', localToUtc(to).toISOString())
      : Promise.resolve({ data: [] }),
  ])

  const staffList = (staff ?? []) as { user_id: string; full_name: string }[]
  const staffName = new Map(staffList.map((s) => [s.user_id, s.full_name]))

  const events: Ev[] = []
  for (const a of (appts ?? []) as unknown as ApptRow[]) {
    const s = utcToLocal(a.starts_at)
    const e = utcToLocal(a.ends_at)
    const who2 = [a.leads?.name ?? a.parties?.name, a.cars ? `${a.cars.make} ${a.cars.model}` : null].filter(Boolean)
    events.push({
      key: a.id,
      href: `/calendar/${a.id}`,
      day: s.day,
      time: s.time,
      end: e.time,
      title: a.title,
      sub: [who2.join(' · '), a.assigned_to ? staffName.get(a.assigned_to) : null].filter(Boolean).join(' — ') || null,
      color: apptKindColor[a.kind] ?? apptKindColor.other,
      muted: a.status === 'cancelled' || a.status === 'no_show',
    })
  }
  for (const l of (followUps ?? []) as { id: string; name: string; next_follow_up: string; assigned_to: string | null }[]) {
    events.push({
      key: 'l' + l.id,
      href: `/crm/${l.id}`,
      day: l.next_follow_up,
      time: null,
      end: null,
      title: `${t('متابعة')}: ${l.name}`,
      sub: l.assigned_to ? staffName.get(l.assigned_to) ?? null : null,
      color: 'bg-white text-amber-800 border-amber-300 border-dashed',
      muted: false,
    })
  }
  for (const r of (reservations ?? []) as unknown as {
    id: string
    car_id: string
    expires_at: string
    cars: { make: string; model: string } | null
    parties: { name: string } | null
  }[]) {
    events.push({
      key: 'r' + r.id,
      href: `/cars/${r.car_id}`,
      day: utcToLocal(r.expires_at).day,
      time: null,
      end: null,
      title: `${t('نهاية حجز')}: ${r.cars?.make ?? ''} ${r.cars?.model ?? ''}`,
      sub: r.parties?.name ?? null,
      color: 'bg-white text-red-700 border-red-300 border-dashed',
      muted: false,
    })
  }
  events.sort((a, b) => (a.day + (a.time ?? '00:00')).localeCompare(b.day + (b.time ?? '00:00')))
  const byDay = new Map<string, Ev[]>()
  for (const e of events) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e])

  const loc = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'
  const monthFmt = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const dayFmt = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
  const wdFmt = new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' })
  const asDate = (d: string) => new Date(`${d}T12:00:00Z`)

  const prev = view === 'month' ? addMonths(anchor, -1) : addDays(anchor, -7)
  const next = view === 'month' ? addMonths(anchor, 1) : addDays(anchor, 7)
  const link = (o: Record<string, string>) => {
    const p = new URLSearchParams({ view, d: anchor, ...(who ? { who } : {}), ...(kind ? { kind } : {}), ...o })
    return `/calendar?${p}`
  }
  const period =
    view === 'month'
      ? monthFmt.format(asDate(anchor))
      : `${dayFmt.format(asDate(from))} — ${dayFmt.format(asDate(addDays(from, 6)))}`
  const canCreate = allow('calendar', 'create')
  const todays = byDay.get(today) ?? []
  const btn = 'rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50'

  return (
    <>
      <PageHeader
        title={t('التقويم والمواعيد')}
        subtitle={t('المعاينات وتجارب القيادة والتسليمات ومتابعات العملاء في مكان واحد')}
        actions={canCreate && <LinkButton href={`/calendar/new?date=${anchor < today ? today : anchor}`}>{t('+ ميعاد جديد')}</LinkButton>}
      />
      <Flash sp={sp} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={link({ d: prev })} className={btn} aria-label={t('اللي قبله')}>
          <span className="inline-block rtl:rotate-180">‹</span>
        </Link>
        <Link href={link({ d: today })} className={btn}>
          {t('النهارده')}
        </Link>
        <Link href={link({ d: next })} className={btn} aria-label={t('اللي بعده')}>
          <span className="inline-block rtl:rotate-180">›</span>
        </Link>
        <h2 className="mx-2 text-lg font-semibold">{period}</h2>
        <div className="ms-auto flex rounded-lg border border-gray-300 bg-white p-0.5 text-sm">
          {(['month', 'week'] as const).map((v) => (
            <Link
              key={v}
              href={link({ view: v })}
              className={`rounded-md px-3 py-1 ${view === v ? 'bg-brand-600 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              {t(v === 'month' ? 'شهر' : 'أسبوع')}
            </Link>
          ))}
        </div>
        <form className="flex flex-wrap gap-2">
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="d" value={anchor} />
          <select name="who" defaultValue={who} className={`${inputCls} w-auto py-1.5`}>
            <option value="">{t('كل الموظفين')}</option>
            <option value="me">{t('مواعيدي أنا')}</option>
            {staffList.map((s) => (
              <option key={s.user_id} value={s.user_id}>
                {s.full_name}
              </option>
            ))}
          </select>
          <select name="kind" defaultValue={kind} className={`${inputCls} w-auto py-1.5`}>
            <option value="">{t('كل الأنواع')}</option>
            {Object.entries(tm(t, apptKindLabel)).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
            {allow('crm') && <option value="follow_ups">{t('متابعات العملاء المحتملين')}</option>}
            {allow('reservations') && <option value="reservations">{t('نهاية الحجوزات')}</option>}
          </select>
          <button className={btn}>{t('عرض')}</button>
        </form>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_18rem]">
        {view === 'month' ? (
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50 text-center text-xs font-medium text-gray-500">
              {days.slice(0, 7).map((d) => (
                <div key={d} className="py-2">
                  {wdFmt.format(asDate(d))}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const list = byDay.get(d) ?? []
                const out = d.slice(0, 7) !== anchor.slice(0, 7)
                return (
                  <div
                    key={d}
                    className={`group min-h-28 border-b border-e border-gray-100 p-1.5 ${out ? 'bg-gray-50/60' : ''}`}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <Link
                        href={link({ view: 'week', d })}
                        className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs ${
                          d === today ? 'bg-brand-600 font-bold text-white' : out ? 'text-gray-400' : 'text-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        {Number(d.slice(8))}
                      </Link>
                      {canCreate && (
                        <Link
                          href={`/calendar/new?date=${d}`}
                          className="hidden h-6 w-6 place-items-center rounded-full text-gray-500 hover:bg-gray-100 group-hover:grid"
                          aria-label={t('ميعاد جديد')}
                        >
                          +
                        </Link>
                      )}
                    </div>
                    <div className="space-y-1">
                      {list.slice(0, 3).map((e) => (
                        <EventChip key={e.key} e={e} compact />
                      ))}
                      {list.length > 3 && (
                        <Link href={link({ view: 'week', d })} className="block px-1 text-xs text-gray-500 hover:underline">
                          +{list.length - 3} {t('كمان')}
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {days.map((d) => {
              const list = byDay.get(d) ?? []
              return (
                <div
                  key={d}
                  className={`flex min-h-48 flex-col rounded-xl border bg-white ${d === today ? 'border-brand-600' : 'border-gray-200'}`}
                >
                  <div className="border-b border-gray-100 px-3 py-2 text-sm">
                    <div className="font-semibold">{wdFmt.format(asDate(d))}</div>
                    <div className="text-xs text-gray-500">{dayFmt.format(asDate(d))}</div>
                  </div>
                  <div className="flex-1 space-y-1.5 p-2">
                    {list.map((e) => (
                      <EventChip key={e.key} e={e} />
                    ))}
                    {!list.length && <p className="py-4 text-center text-xs text-gray-400">{t('مفيش مواعيد')}</p>}
                  </div>
                  {canCreate && (
                    <Link href={`/calendar/new?date=${d}`} className="border-t border-gray-100 px-3 py-1.5 text-center text-xs text-gray-500 hover:bg-gray-50">
                      {t('+ إضافة')}
                    </Link>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="space-y-4">
          <Card title={t('مواعيد النهارده')}>
            {todays.length ? (
              <div className="space-y-2">
                {todays.map((e) => (
                  <EventChip key={e.key} e={e} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">{t('مفيش مواعيد النهارده')}</p>
            )}
          </Card>
          <Card title={t('الألوان')}>
            <ul className="space-y-1.5 text-sm">
              {Object.entries(tm(t, apptKindLabel)).map(([k, l]) => (
                <li key={k} className="flex items-center gap-2">
                  <span className={`h-3 w-3 rounded border ${apptKindColor[k]}`} />
                  {l}
                </li>
              ))}
              <li className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-dashed border-amber-300" />
                {t('متابعة عميل محتمل')}
              </li>
              <li className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-dashed border-red-300" />
                {t('نهاية حجز')}
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}

function EventChip({ e, compact = false }: { e: Ev; compact?: boolean }) {
  return (
    <Link
      href={e.href}
      title={[e.time, e.title, e.sub].filter(Boolean).join(' · ')}
      className={`block rounded-md border px-1.5 py-1 text-xs leading-tight transition hover:brightness-95 ${e.color} ${
        e.muted ? 'line-through opacity-50' : ''
      }`}
    >
      <span className="flex items-baseline gap-1">
        {e.time && (
          <span dir="ltr" className="shrink-0 font-semibold tabular-nums">
            {e.time}
          </span>
        )}
        <span className={compact ? 'truncate' : ''}>{e.title}</span>
      </span>
      {!compact && e.sub && <span className="mt-0.5 block opacity-80">{e.sub}</span>}
      {!compact && e.end && (
        <span dir="ltr" className="mt-0.5 block text-[10px] opacity-70 tabular-nums">
          {e.time} – {e.end}
        </span>
      )}
    </Link>
  )
}
