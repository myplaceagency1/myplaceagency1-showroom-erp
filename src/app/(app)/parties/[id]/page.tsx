import { allRows } from '@/lib/all-rows'
import { PrintButton } from '@/components/print-button'
import { getT } from '@/lib/i18n'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getContext } from '@/lib/context'
import { Card, Flash, LinkButton, Money, PageHeader, Stat, Table, Td, type SP } from '@/components/ui'
import { PartyForm } from '@/components/party-form'
import { fmtDate, fmtMoney } from '@/lib/format'
import { updateParty } from '../actions'

export default async function PartyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId } = await getContext()
  const { data: party } = await supabase.from('parties').select('*').eq('id', id).eq('tenant_id', tenantId).single()
  if (!party) notFound()
  // كل الباقي بالتوازي: مفيش استعلام فيهم محتاج نتيجة التاني
  const [{ data: bal }, { data: lines }, { data: cars }, { data: acts }, { data: resv }, { data: appts }, { data: pays }] = await Promise.all([
    supabase.from('party_balances').select('*').eq('party_id', id).single(),
    allRows(() => supabase.from('party_statement').select('*').eq('party_id', id).eq('tenant_id', tenantId).order('entry_date').order('entry_no'), ['side', 'debit', 'credit']),
    supabase.from('cars').select('id, make, model, model_year, vin, status').eq('owner_party_id', id),
    // سجل نشاط موحد للطرف (كل جدول بصلاحياته)
    supabase.from('sales').select('id, sale_date, sale_price').eq('customer_party_id', id).eq('tenant_id', tenantId),
    supabase.from('reservations').select('id, car_id, reserved_at, amount').eq('party_id', id).eq('tenant_id', tenantId),
    supabase.from('appointments').select('id, title, starts_at').eq('party_id', id).eq('tenant_id', tenantId),
    supabase.from('payments').select('id, payment_date, amount, direction').eq('party_id', id).eq('tenant_id', tenantId),
  ])
  const timeline = [
    ...(acts ?? []).map((x) => ({ at: x.sale_date as string, text: t('بيع'), amount: x.sale_price, href: `/sales/${x.id}` })),
    ...(resv ?? []).map((x) => ({ at: x.reserved_at as string, text: t('حجز'), amount: x.amount, href: `/cars/${x.car_id}` })),
    ...(appts ?? []).map((x) => ({ at: x.starts_at as string, text: x.title as string, amount: null, href: `/calendar/${x.id}` })),
    ...(pays ?? []).map((x) => ({ at: x.payment_date as string, text: t(x.direction === 'in' ? 'سند قبض' : 'سند صرف'), amount: x.amount, href: '/payments' })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50)
  const net = Number(bal?.net_balance ?? 0)
  return (
    <>
      <PageHeader
        title={party.name}
        subtitle={t('كشف الحساب وبيانات الطرف')}
        actions={
          <>
            <PrintButton label="طباعة كشف الحساب" />
            <LinkButton href={`/payments/new?party=${id}&direction=in`}>{t('تحصيل منه')}</LinkButton>
            <LinkButton href={`/payments/new?party=${id}&direction=out`} variant="secondary">
              {t('دفع له')}
            </LinkButton>
            {Number(bal?.receivable) > 0 && Number(bal?.payable) > 0 && (
              <LinkButton href={`/settlements?party=${id}`} variant="secondary">
                {t('مقاصة')}
              </LinkButton>
            )}
          </>
        }
      />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3">
        <Stat label={t('لينا عنده')} value={fmtMoney(bal?.receivable)} />
        <Stat label={t('علينا له')} value={fmtMoney(bal?.payable)} />
        <Stat
          label={t('الصافي')}
          value={fmtMoney(Math.abs(net))}
          hint={net > 0 ? t('الطرف مديون للمعرض') : net < 0 ? t('المعرض مديون للطرف') : t('الحساب متقفل')}
        />
      </div>

      <Card title={t('كشف الحساب')} className="mb-6">
        <Table head={[t('التاريخ'), t('رقم القيد'), t('البيان'), t('مدين'), t('دائن'), t('الرصيد')]} empty={!lines?.length}>
          {(lines ?? []).map((l, i) => (
            <tr key={i}>
              <Td>{fmtDate(l.entry_date)}</Td>
              <Td className="text-gray-500">{l.entry_no}</Td>
              <Td>
                {l.description}
                {l.car_id && (
                  <Link href={`/cars/${l.car_id}`} className="ms-2 text-xs text-brand-700">
                    {t('العربية')}
                  </Link>
                )}
              </Td>
              <Td>{Number(l.debit) ? <Money v={l.debit} /> : ''}</Td>
              <Td>{Number(l.credit) ? <Money v={l.credit} /> : ''}</Td>
              <Td className="font-semibold">
                <Money v={l.running_balance} />
              </Td>
            </tr>
          ))}
        </Table>
      </Card>

      {!!cars?.length && (
        <Card title={t('عربيات أمانة من الطرف ده')} className="mb-6">
          <ul className="space-y-1 text-sm">
            {cars.map((c) => (
              <li key={c.id}>
                <Link href={`/cars/${c.id}`} className="text-brand-700">
                  {c.make} {c.model} {c.model_year ?? ''} — {c.vin}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={t('بيانات الطرف')} className="max-w-3xl">
        <PartyForm action={updateParty} party={party} submit={t('حفظ التعديلات')} />
      </Card>
      {timeline.length > 0 && (
        <Card title={t('سجل النشاط')} className="mt-6 print:hidden">
          <ul className="divide-y divide-gray-100 text-sm">
            {timeline.map((x, n) => (
              <li key={n} className="flex items-center justify-between gap-3 py-2">
                <Link href={x.href} className="min-w-0 truncate text-brand-700">{x.text}</Link>
                <span className="flex shrink-0 gap-4 text-gray-500">
                  {x.amount != null && <Money v={x.amount} />}
                  <span>{fmtDate(x.at)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
