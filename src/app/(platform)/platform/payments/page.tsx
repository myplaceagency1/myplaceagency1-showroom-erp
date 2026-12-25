import Link from 'next/link'
import { getT, tf } from '@/lib/i18n'
import { Flash, Money, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate, fmtMoney, today } from '@/lib/format'
import { getPlatform, methodLabel } from '@/lib/platform'

export default async function Payments({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase } = await getPlatform()
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? '') ? sp.month! : today().slice(0, 7)
  const [y, m] = month.split('-').map(Number)
  const { data, error } = await supabase
    .from('subscription_payments')
    .select('*, tenants(name), plans(name)')
    .gte('paid_at', `${month}-01`)
    .lt('paid_at', new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10))
    .order('paid_at', { ascending: false })
  if (error) throw new Error(error.message)
  const total = (data ?? []).filter((p) => !p.voided_at).reduce((a, p) => a + Number(p.amount), 0)

  return (
    <>
      <PageHeader
        title={t('المدفوعات')}
        subtitle={tf(t, 'اتحصّل {0} ج.م في الشهر', fmtMoney(total))}
        actions={
          <form className="flex gap-2">
            <input name="month" type="month" defaultValue={month} aria-label={t('الشهر')} className={`${inputCls} min-h-11`} />
            <SubmitButton variant="secondary">{t('اعرض')}</SubmitButton>
          </form>
        }
      />
      <Flash sp={sp} />
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
        {!data?.length && <li className="p-6 text-center text-sm text-gray-500">{t('مفيش دفعات في الشهر ده. الدفعة بتتسجل من صفحة المشترك.')}</li>}
        {(data ?? []).map((p) => (
          <li key={p.id}>
            <Link href={`/platform/tenants/${p.tenant_id}`} className={`flex items-center justify-between gap-4 p-4 hover:bg-gray-50 ${p.voided_at ? 'text-gray-500 line-through' : ''}`}>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{p.tenants?.name}</span>
                <span className="block text-sm text-gray-500">{tf(t, 'باقة {0} من {1} لـ {2}', t(p.plans?.name ?? ''), fmtDate(p.period_from), fmtDate(p.period_to))}</span>
              </span>
              <span className="shrink-0 text-end">
                <b><Money v={p.amount} /></b>
                <span className="block text-sm text-gray-500">{t(methodLabel[p.method])}، {fmtDate(p.paid_at)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
