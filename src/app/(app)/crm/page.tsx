import { getT, tm, tf } from '@/lib/i18n'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { Badge, Flash, LinkButton, Money, PageHeader, Stat, inputCls, type SP } from '@/components/ui'
import { activeStages, interestLabel, interestTone, leadSourceLabel, leadStageLabel, leadStageTone } from '@/lib/labels'
import { Table, Td } from '@/components/ui'
import { QuickCall } from '@/components/quick-call'
import { fmtDate, today } from '@/lib/format'
import { moveStage } from './actions'

type Lead = {
  id: string
  name: string
  phone: string | null
  source: string
  stage: string
  interest_level: string | null
  last_contact_at: string | null
  interest: string | null
  budget: number | null
  next_follow_up: string | null
  updated_at: string
  car: { make: string; model: string } | null
}

export default async function CrmPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId } = await getContext()
  const monthStart = `${today().slice(0, 7)}-01`

  let q = supabase
    .from('leads')
    .select('id, name, phone, source, stage, interest, budget, next_follow_up, updated_at, interest_level, last_contact_at, car:cars!leads_tenant_id_car_id_fkey(make, model)')
    .eq('tenant_id', tenantId)
    .order('next_follow_up', { ascending: true, nullsFirst: false })
    .order('updated_at', { ascending: false })
    .limit(500)
  if (sp.source) q = q.eq('source', sp.source)
  if (sp.q) {
    const term = sp.q.replace(/[,()%*]/g, ' ').trim()
    if (term) q = q.or(`name.ilike.*${term}*,phone.ilike.*${term}*,interest.ilike.*${term}*`)
  }
  const [{ data }, { count: newThisMonth }, { count: wonMonth }, { count: lostMonth }, { count: openRequests }] = await Promise.all([
    q,
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).gte('created_at', monthStart),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('stage', 'won').gte('updated_at', monthStart),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('stage', 'lost').gte('updated_at', monthStart),
    supabase.from('car_requests').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'open'),
  ])
  const leads = (data ?? []) as unknown as Lead[]
  const view = ['won', 'lost', 'all'].includes(sp.v ?? '') ? sp.v! : 'board'
  let lq = supabase
    .from('leads')
    .select(
      'id, name, phone, source, stage, interest, budget, interest_level, lost_reason, party_id, updated_at, created_at, last_contact_at, car:cars!leads_tenant_id_car_id_fkey(make, model)',
    )
    .eq('tenant_id', tenantId)
    .order('updated_at', { ascending: false })
    .limit(500)
  if (view === 'won' || view === 'lost') lq = lq.eq('stage', view)
  if (sp.source) lq = lq.eq('source', sp.source)
  if (sp.q) {
    const term = sp.q.replace(/[,()%*]/g, ' ').trim()
    if (term) lq = lq.or(`name.ilike.*${term}*,phone.ilike.*${term}*,interest.ilike.*${term}*`)
  }
  const { data: listData } = view === 'board' ? { data: [] } : await lq
  const listRows = (listData ?? []) as unknown as (Lead & { lost_reason: string | null; party_id: string | null; created_at: string })[]
  const tabs: [string, string][] = [
    ['board', 'لوحة المتابعة'],
    ['won', 'اشتروا'],
    ['lost', 'ما اشتروش'],
    ['all', 'كل العملاء'],
  ]
  const todayStr = today()
  const due = leads.filter((l) => activeStages.includes(l.stage as never) && l.next_follow_up && l.next_follow_up <= todayStr)
  const closed = (wonMonth ?? 0) + (lostMonth ?? 0)
  const rate = closed ? Math.round(((wonMonth ?? 0) / closed) * 100) : null

  return (
    <>
      <PageHeader
        title={t('إدارة العملاء')}
        subtitle={t('العملاء المحتملين من أول استفسار لحد الشراء')}
        actions={
          <>
            <LinkButton href="/crm/new">{t('عميل محتمل جديد')}</LinkButton>
            <LinkButton href="/crm/activity" variant="secondary">
              {t('نشاط فريق المبيعات')}
            </LinkButton>
            <LinkButton href="/crm/import" variant="secondary">
              {t('استيراد ليدز من إكسيل')}
            </LinkButton>
            <LinkButton href="/crm/whatsapp" variant="secondary">
              {t('محادثات واتساب')}
            </LinkButton>
            <LinkButton href="/crm/requests" variant="secondary">
              {t('طلبات العربيات (')}{openRequests ?? 0})
            </LinkButton>
          </>
        }
      />
      <Flash sp={sp} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label={t('عملاء جدد الشهر ده')} value={newThisMonth ?? 0} />
        <Stat label={t('متابعات مستحقة النهارده')} value={due.length} hint={due.length ? t('متعلّمة بالأحمر في اللوحة') : t('مفيش متأخرات')} />
        <Stat label={t('اشتروا الشهر ده')} value={wonMonth ?? 0} hint={tf(t, 'وما اشتروش {0}', lostMonth ?? 0)} href="/crm?v=won" />
        <Stat label={t('نسبة التحويل')} value={rate === null ? '—' : `${rate}%`} hint={t('من اللي اتقفلوا الشهر ده')} />
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1 text-sm">
        {tabs.map(([k, l]) => (
          <Link key={k} href={k === 'board' ? '/crm' : `/crm?v=${k}`} className={`whitespace-nowrap rounded-lg px-4 py-2 font-medium ${view === k ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {t(l)}
          </Link>
        ))}
      </div>

      <form className="mb-4 flex flex-wrap gap-2">
        {view !== 'board' && <input type="hidden" name="v" value={view} />}
        <input name="q" defaultValue={sp.q} placeholder={t('اسم، تليفون، أو العربية المطلوبة')} className={`${inputCls} max-w-xs bg-white`} />
        <select name="source" defaultValue={sp.source ?? ''} className={`${inputCls} max-w-[11rem]`}>
          <option value="">{t('كل المصادر')}</option>
          {Object.entries(tm(t, leadSourceLabel)).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <button className="rounded-lg border border-gray-300 bg-white px-4 text-sm">{t('عرض')}</button>
      </form>

      {view !== 'board' && (
        <Table
          head={[t('العميل'), t('التليفون'), t('المرحلة'), t('الاهتمام'), t('العربية / الطلب'), t('الميزانية'), view === 'won' ? t('تاريخ الشراء') : view === 'lost' ? t('السبب') : t('آخر تحديث'), '']}
          empty={!listRows.length}
        >
          {listRows.map((l) => (
            <tr key={l.id}>
              <Td>
                <Link href={`/crm/${l.id}`} className="font-medium text-brand-700 hover:underline">
                  {l.name}
                </Link>
                <div className="text-xs text-gray-500">{t(leadSourceLabel[l.source])}</div>
              </Td>
              <Td>
                <span dir="ltr">{l.phone ?? '—'}</span>
              </Td>
              <Td>
                <Badge tone={leadStageTone[l.stage]}>{tm(t, leadStageLabel)[l.stage]}</Badge>
              </Td>
              <Td>{l.interest_level ? <Badge tone={interestTone[l.interest_level]}>{tm(t, interestLabel)[l.interest_level]}</Badge> : '—'}</Td>
              <Td className="max-w-56 truncate">{l.car ? `${l.car.make} ${l.car.model}` : (l.interest ?? '—')}</Td>
              <Td>{l.budget ? <Money v={l.budget} /> : '—'}</Td>
              <Td className={view === 'lost' ? 'max-w-56 whitespace-normal text-gray-600' : ''}>{view === 'lost' ? (l.lost_reason ?? '—') : fmtDate(l.updated_at)}</Td>
              <Td>
                {l.party_id && (
                  <Link href={`/parties/${l.party_id}`} className="text-xs text-brand-700 hover:underline">
                    {t('ملف العميل وكشف حسابه')}
                  </Link>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      )}

      {view === 'board' && (
      <div className="flex gap-4 overflow-x-auto pb-4">
        {activeStages.map((stage) => {
          const col = leads.filter((l) => l.stage === stage)
          return (
            <section key={stage} className="w-72 shrink-0 rounded-xl bg-gray-100 p-3">
              <h2 className="mb-3 flex items-center justify-between px-1 text-sm font-semibold">
                {t(leadStageLabel[stage])}
                <span className="rounded-full bg-white px-2 text-xs text-gray-600">{col.length}</span>
              </h2>
              <div className="space-y-2">
                {col.map((l) => {
                  const overdue = l.next_follow_up && l.next_follow_up <= todayStr
                  return (
                    <div key={l.id} className={`rounded-lg border bg-white p-3 text-sm ${overdue ? 'border-red-300' : 'border-gray-200'}`}>
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/crm/${l.id}`} className="font-semibold text-brand-700">
                          {l.name}
                        </Link>
                        <QuickCall leadId={l.id} phone={l.phone} name={l.name} back="/crm" followUp={l.next_follow_up} compact />
                      </div>
                      {l.interest_level && (
                        <div className="mt-1">
                          <Badge tone={interestTone[l.interest_level]}>{tm(t, interestLabel)[l.interest_level]}</Badge>
                        </div>
                      )}
                      <div className="mt-0.5 text-xs text-gray-500">
                        {t(leadSourceLabel[l.source])}
                        {l.phone && (
                          <>
                            {' · '}
                            <span dir="ltr">{l.phone}</span>
                          </>
                        )}
                      </div>
                      {(l.car || l.interest) && (
                        <div className="mt-2 text-xs text-gray-700">{l.car ? `${l.car.make} ${l.car.model}` : l.interest}</div>
                      )}
                      {l.budget && (
                        <div className="mt-1 text-xs text-gray-600">
                          {t('الميزانية')} <Money v={l.budget} />
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        {l.next_follow_up ? (
                          <Badge tone={overdue ? 'red' : 'gray'}>{t('متابعة')} {fmtDate(l.next_follow_up)}</Badge>
                        ) : (
                          <span />
                        )}
                        <form action={moveStage} className="flex">
                          <input type="hidden" name="lead_id" value={l.id} />
                          <select name="stage" defaultValue={l.stage} className="rounded border border-gray-200 px-1 py-0.5 text-xs">
                            {Object.entries(tm(t, leadStageLabel)).map(([k, lab]) => (
                              <option key={k} value={k} disabled={k === 'lost'}>
                                {lab}
                              </option>
                            ))}
                          </select>
                          <button className="ms-1 rounded border border-gray-200 px-1.5 text-xs">{t('نقل')}</button>
                        </form>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
      )}
      {view === 'board' && (
        <p className="text-xs text-gray-500">
          {t('"ما اشتراش" بيتحدد من صفحة العميل عشان تكتب السبب. اللي اشتروا وما اشتروش موجودين في التبويبات اللي فوق.')}
        </p>
      )}
    </>
  )
}
