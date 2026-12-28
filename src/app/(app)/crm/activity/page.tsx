import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tf, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, PageHeader, Stat, Table, Td, inputCls, type SP } from '@/components/ui'
import { fmtDate } from '@/lib/format'
import { addDays, isDay, localToUtc, todayLocal, utcToLocal, weekStart } from '@/lib/tz'
import { callResultLabel, interestLabel, interestTone, leadStageLabel } from '@/lib/labels'

type Row = {
  user_id: string
  full_name: string
  calls: number
  calls_answered: number
  whatsapp: number
  visits: number
  test_drives: number
  offers: number
  leads_touched: number
  new_assigned: number
  open_leads: number
  very_interested: number
  interested: number
  thinking: number
  not_interested: number
  followups_due: number
  overdue: number
  won: number
  lost: number
  avg_first_response_min: number | null
}

const SHOW = ['touched', 'very_interested', 'interested', 'thinking', 'not_interested', 'open', 'overdue'] as const

function fmtMinutes(m: number | null, t: (s: string) => string) {
  if (m == null) return '—'
  if (m < 60) return `${m} ${t('دقيقة')}`
  if (m < 1440) return `${Math.round(m / 60)} ${t('ساعة')}`
  return `${Math.round(m / 1440)} ${t('يوم')}`
}

export default async function SalesActivity({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow, user } = await getContext()
  if (!allow('crm')) redirect('/dashboard')
  const seeAll = allow('reports') || allow('users')

  const today = todayLocal()
  const presets: [string, string, string][] = [
    ['today', 'النهارده', today],
    ['yesterday', 'امبارح', addDays(today, -1)],
    ['week', 'الأسبوع ده', weekStart(today)],
    ['month', 'الشهر ده', today.slice(0, 8) + '01'],
  ]
  const preset = presets.find(([k]) => k === sp.p)
  let from = isDay(sp.from) ? sp.from : today
  let to = isDay(sp.to) ? sp.to : today
  if (preset) {
    from = preset[2]
    to = preset[0] === 'yesterday' ? preset[2] : today
  }
  const active = preset?.[0] ?? (!sp.from && !sp.to ? 'today' : '')

  const { data } = await supabase.rpc('sales_activity_report', { p_tenant: tenantId, p_from: from, p_to: to })
  const rows = (data ?? []) as Row[]
  const sum = (k: keyof Row) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0)
  const q = (o: Record<string, string>) => `/crm/activity?${new URLSearchParams({ from, to, ...o })}`

  // التفاصيل: أسماء العملاء ورا أي رقم
  const showUser = seeAll ? sp.user : user.id
  const show = SHOW.includes(sp.show as never) ? sp.show! : ''
  let detail: { id: string; name: string; phone: string | null; stage: string; interest: string | null; last: string | null; follow: string | null; result?: string | null; calls?: number }[] = []
  if (show && showUser) {
    if (show === 'open' || show === 'overdue') {
      let lq = supabase
        .from('leads')
        .select('id, name, phone, stage, interest_level, last_contact_at, next_follow_up')
        .eq('tenant_id', tenantId)
        .eq('assigned_to', showUser)
        .not('stage', 'in', '(won,lost)')
        .order('next_follow_up', { ascending: true, nullsFirst: false })
        .limit(300)
      if (show === 'overdue') lq = lq.lt('next_follow_up', today)
      const { data: ls } = await lq
      detail = (ls ?? []).map((l) => ({ id: l.id, name: l.name, phone: l.phone, stage: l.stage, interest: l.interest_level, last: l.last_contact_at, follow: l.next_follow_up }))
    } else {
      const { data: acts } = await supabase
        .from('lead_activities')
        .select('lead_id, kind, result, interest, at, lead:leads!inner(id, name, phone, stage, next_follow_up)')
        .eq('tenant_id', tenantId)
        .eq('created_by', showUser)
        .neq('kind', 'note')
        .gte('at', localToUtc(from).toISOString())
        .lt('at', localToUtc(addDays(to, 1)).toISOString())
        .order('at', { ascending: false })
        .limit(1000)
      const by = new Map<string, (typeof detail)[number]>()
      for (const a of (acts ?? []) as unknown as { lead_id: string; kind: string; result: string | null; interest: string | null; at: string; lead: { id: string; name: string; phone: string | null; stage: string; next_follow_up: string | null } }[]) {
        const cur = by.get(a.lead_id)
        if (!cur)
          by.set(a.lead_id, { id: a.lead.id, name: a.lead.name, phone: a.lead.phone, stage: a.lead.stage, interest: a.interest, last: a.at, follow: a.lead.next_follow_up, result: a.result, calls: a.kind === 'call' ? 1 : 0 })
        else {
          if (!cur.interest && a.interest) cur.interest = a.interest
          if (a.kind === 'call') cur.calls = (cur.calls ?? 0) + 1
        }
      }
      detail = [...by.values()].filter((d) => show === 'touched' || d.interest === show)
    }
  }
  const showName = rows.find((r) => r.user_id === showUser)?.full_name
  const showLabel: Record<string, string> = {
    touched: 'العملاء اللي اتواصل معاهم',
    very_interested: 'مهتم جدًا',
    interested: 'مهتم',
    thinking: 'محتاج يفكر',
    not_interested: 'مش مهتم',
    open: 'العملاء المفتوحين معاه',
    overdue: 'متابعات متأخرة',
  }

  const N = ({ v, user: u, s, tone }: { v: number; user: string; s?: string; tone?: string }) =>
    s && v > 0 ? (
      <Link href={q({ user: u, show: s })} className={`font-semibold tabular-nums hover:underline ${tone ?? 'text-brand-700'}`}>
        {v}
      </Link>
    ) : (
      <span className={`tabular-nums ${v ? '' : 'text-gray-300'}`}>{v}</span>
    )

  return (
    <>
      <PageHeader
        title={t('نشاط فريق المبيعات')}
        subtitle={from === to ? tf(t, 'يوم {0}', fmtDate(from)) : tf(t, 'من {0} لحد {1}', fmtDate(from), fmtDate(to))}
        actions={<Link href="/crm/targets" className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50">{t('الأهداف والتنبيهات')}</Link>}
      />

      <form className="mb-6 flex flex-wrap items-end gap-2 rounded-xl border border-gray-200 bg-white p-3">
        {presets.map(([k, l]) => (
          <Link key={k} href={`/crm/activity?p=${k}`} className={`rounded-lg px-3 py-2 text-sm ${active === k ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {t(l)}
          </Link>
        ))}
        <span className="mx-1 h-6 w-px bg-gray-200" />
        <input type="date" name="from" defaultValue={from} className={`${inputCls} w-auto`} />
        <input type="date" name="to" defaultValue={to} className={`${inputCls} w-auto`} />
        <button className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50">{t('عرض')}</button>
      </form>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        <Stat icon="phone" tone="blue" label={t('مكالمات')} value={sum('calls')} hint={tf(t, 'ردوا {0}', sum('calls_answered'))} />
        <Stat icon="lead" tone="gray" label={t('عملاء اتواصل معاهم')} value={sum('leads_touched')} hint={tf(t, 'واتساب {0} · زيارات {1}', sum('whatsapp'), sum('visits'))} />
        <Stat icon="spark" tone="green" label={t('مهتمين')} value={sum('very_interested') + sum('interested')} hint={tf(t, 'منهم مهتم جدًا {0}', sum('very_interested'))} />
        <Stat icon="clock" tone="amber" label={t('محتاج يفكر')} value={sum('thinking')} hint={tf(t, 'مش مهتم {0}', sum('not_interested'))} />
        <Stat icon="tag" tone="red" label={t('اشتروا')} value={sum('won')} hint={tf(t, 'ما اشتروش {0}', sum('lost'))} />
      </div>

      <Card title={t('لكل موظف')}>
        <div className="overflow-x-auto">
          <Table
            head={[
              t('الموظف'),
              t('مكالمات'),
              t('ردوا'),
              t('واتساب'),
              t('زيارات وتجارب'),
              t('اتواصل مع'),
              t('مهتم جدًا'),
              t('مهتم'),
              t('محتاج يفكر'),
              t('مش مهتم'),
              t('مفتوحين معاه'),
              t('متأخرة'),
              t('اشتروا'),
              t('سرعة أول رد'),
            ]}
            empty={!rows.length}
          >
            {rows.map((r) => (
              <tr key={r.user_id} className={sp.user === r.user_id ? 'bg-brand-50/50' : ''}>
                <Td className="font-medium">{r.full_name}</Td>
                <Td>
                  <N v={r.calls} user={r.user_id} s="touched" />
                </Td>
                <Td>
                  <span className="tabular-nums">{r.calls ? `${r.calls_answered} (${Math.round((r.calls_answered / r.calls) * 100)}%)` : '—'}</span>
                </Td>
                <Td>
                  <N v={r.whatsapp} user={r.user_id} />
                </Td>
                <Td>
                  <N v={r.visits + r.test_drives} user={r.user_id} />
                </Td>
                <Td>
                  <N v={r.leads_touched} user={r.user_id} s="touched" />
                </Td>
                <Td>
                  <N v={r.very_interested} user={r.user_id} s="very_interested" tone="text-green-700" />
                </Td>
                <Td>
                  <N v={r.interested} user={r.user_id} s="interested" />
                </Td>
                <Td>
                  <N v={r.thinking} user={r.user_id} s="thinking" tone="text-amber-700" />
                </Td>
                <Td>
                  <N v={r.not_interested} user={r.user_id} s="not_interested" tone="text-red-700" />
                </Td>
                <Td>
                  <N v={r.open_leads} user={r.user_id} s="open" />
                  {r.new_assigned > 0 && <span className="ms-1 text-xs text-gray-500">(+{r.new_assigned} {t('جديد')})</span>}
                </Td>
                <Td>
                  <N v={r.overdue} user={r.user_id} s="overdue" tone="text-red-700" />
                </Td>
                <Td>
                  <N v={r.won} user={r.user_id} tone="text-green-700" />
                </Td>
                <Td className={r.avg_first_response_min != null && r.avg_first_response_min > 120 ? 'text-red-700' : ''}>
                  {fmtMinutes(r.avg_first_response_min, t)}
                </Td>
              </tr>
            ))}
          </Table>
        </div>
        <p className="mt-3 text-xs text-gray-500">
          {t('الأرقام من المكالمات والمتابعات اللي الموظفين بيسجلوها. "اتواصل مع" = عدد العملاء المختلفين اللي كلمهم أو حاول يكلمهم. الاهتمام = آخر تقييم سجله الموظف للعميل في الفترة. سرعة أول رد = متوسط الوقت من تسجيل العميل الجديد لحد أول تواصل.')}
        </p>
      </Card>

      {show && showUser && (
        <Card
          title={`${t(showLabel[show])} — ${showName ?? ''}`}
          className="mt-6"
          actions={
            <Link href={q({})} className="text-xs text-gray-500 hover:underline">
              {t('إغلاق')}
            </Link>
          }
        >
          <Table head={[t('العميل'), t('التليفون'), t('المرحلة'), t('الاهتمام'), show === 'open' || show === 'overdue' ? t('آخر تواصل') : t('آخر محاولة'), t('المتابعة الجاية')]} empty={!detail.length}>
            {detail.map((d) => (
              <tr key={d.id}>
                <Td>
                  <Link href={`/crm/${d.id}`} className="font-medium text-brand-700 hover:underline">
                    {d.name}
                  </Link>
                </Td>
                <Td>
                  <span dir="ltr">{d.phone ?? '—'}</span>
                </Td>
                <Td>{tm(t, leadStageLabel)[d.stage]}</Td>
                <Td>
                  {d.interest ? <Badge tone={interestTone[d.interest]}>{tm(t, interestLabel)[d.interest]}</Badge> : '—'}
                  {d.result && d.result !== 'answered' && <span className="ms-1 text-xs text-gray-500">{tm(t, callResultLabel)[d.result]}</span>}
                </Td>
                <Td>{d.last ? `${fmtDate(d.last)} ${utcToLocal(d.last).time}` : '—'}</Td>
                <Td className={d.follow && d.follow < today ? 'text-red-700' : ''}>{d.follow ? fmtDate(d.follow) : '—'}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
