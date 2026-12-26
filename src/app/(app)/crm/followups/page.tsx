import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, PageHeader } from '@/components/ui'
import { fmtDate } from '@/lib/format'
import { addDays, todayLocal } from '@/lib/tz'

export default async function Followups() {
  const t = await getT()
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('crm')) redirect('/dashboard')
  const today = todayLocal()
  const { data } = await supabase
    .from('leads')
    .select('id, name, phone, interest, next_follow_up')
    .eq('tenant_id', tenantId)
    .not('stage', 'in', '(won,lost)')
    .lte('next_follow_up', addDays(today, 7))
    .order('next_follow_up')
    .limit(300)
  const rows = data ?? []
  const groups = [
    ['متأخرة', rows.filter((r) => r.next_follow_up < today)],
    ['النهارده', rows.filter((r) => r.next_follow_up === today)],
    ['خلال أسبوع', rows.filter((r) => r.next_follow_up > today)],
  ] as const

  return (
    <>
      <PageHeader title={t('المتابعات')} />
      <div className="grid gap-4 lg:grid-cols-3">
        {groups.map(([label, list]) => (
          <Card key={label} title={`${t(label)} (${list.length})`}>
            <ul className="divide-y divide-gray-100 text-sm">
              {list.map((l) => (
                <li key={l.id} className="py-2.5">
                  <Link href={`/crm/${l.id}`} className="font-semibold text-brand-700">{l.name}</Link>
                  <div className="text-xs text-gray-500">{fmtDate(l.next_follow_up)}{l.interest && ` · ${l.interest}`}</div>
                  {l.phone && (
                    <div className="mt-1 flex gap-4 text-xs font-semibold">
                      <a href={`tel:${l.phone}`} className="text-brand-700">{t('اتصال')}</a>
                      <a href={`https://wa.me/${l.phone.replace(/\D/g, '').replace(/^0(?=1)/, '20')}`} target="_blank" rel="noreferrer" className="text-brand-700">{t('واتساب')}</a>
                    </div>
                  )}
                </li>
              ))}
              {!list.length && <li className="py-2 text-gray-500">{t('مفيش')}</li>}
            </ul>
          </Card>
        ))}
      </div>
    </>
  )
}
