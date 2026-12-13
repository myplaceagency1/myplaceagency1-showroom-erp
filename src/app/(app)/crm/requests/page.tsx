import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, Money, PageHeader, Table, Td, type SP } from '@/components/ui'
import { fmtDate } from '@/lib/format'
import { closeRequest } from '../actions'

export default async function RequestsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId } = await getContext()
  const [{ data: reqs }, { data: matches }] = await Promise.all([
    supabase
      .from('car_requests')
      .select('*, lead:leads!car_requests_tenant_id_lead_id_fkey(id, name, phone), party:parties!car_requests_tenant_id_party_id_fkey(id, name)')
      .eq('tenant_id', tenantId)
      .eq('status', 'open')
      .order('created_at', { ascending: false }),
    supabase.from('request_matches').select('*').eq('tenant_id', tenantId),
  ])

  return (
    <>
      <PageHeader
        title={t('طلبات العربيات')}
        subtitle={t('عملاء طلبوا عربية مش موجودة. أول ما تدخل عربية مطابقة للمخزون، بتظهر جنب الطلب.')}
      />
      <Flash sp={sp} />
      <Card>
        <Table head={[t('العميل'), t('المطلوب'), t('الميزانية'), t('من'), t('عربيات مطابقة'), '']} empty={!reqs?.length}>
          {(reqs ?? []).map((r) => {
            const lead = r.lead as { id: string; name: string; phone: string | null } | null
            const party = r.party as { id: string; name: string } | null
            const m = (matches ?? []).filter((x) => x.request_id === r.id)
            return (
              <tr key={r.id} className={m.length ? 'bg-green-50/50' : ''}>
                <Td>
                  {lead ? (
                    <Link href={`/crm/${lead.id}`} className="font-semibold text-brand-700">
                      {lead.name}
                    </Link>
                  ) : (
                    party && (
                      <Link href={`/parties/${party.id}`} className="font-semibold text-brand-700">
                        {party.name}
                      </Link>
                    )
                  )}
                  {lead?.phone && (
                    <div className="text-xs text-gray-500" dir="ltr">
                      {lead.phone}
                    </div>
                  )}
                </Td>
                <Td>
                  {r.make} {r.model ?? ''}
                  {(r.year_min || r.year_max) && (
                    <span className="text-gray-500">
                      {' '}
                      ({r.year_min ?? '…'} - {r.year_max ?? '…'})
                    </span>
                  )}
                  {r.condition && <span className="text-gray-500"> · {r.condition === 'new' ? t('جديدة') : t('مستعملة')}</span>}
                </Td>
                <Td>{r.budget_max ? <Money v={r.budget_max} /> : '—'}</Td>
                <Td>{fmtDate(r.created_at)}</Td>
                <Td>
                  {m.length ? (
                    <div className="space-y-1">
                      {m.map((x) => (
                        <div key={x.car_id}>
                          <Badge tone="green">{t('مطابقة')}</Badge>{' '}
                          <Link href={`/cars/${x.car_id}`} className="text-brand-700">
                            {x.make} {x.model} {x.model_year ?? ''}
                          </Link>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-gray-400">{t('لسه')}</span>
                  )}
                </Td>
                <Td>
                  <form action={closeRequest}>
                    <input type="hidden" name="request_id" value={r.id} />
                    <input type="hidden" name="status" value="fulfilled" />
                    <button className="text-xs text-brand-700">{t('اتنفذ')}</button>
                  </form>
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}
