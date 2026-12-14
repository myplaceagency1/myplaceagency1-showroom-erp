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
  const { data: bal } = await supabase.from('party_balances').select('*').eq('party_id', id).single()
  const { data: lines } = await supabase
    .from('party_statement')
    .select('*')
    .eq('party_id', id)
    .order('entry_date')
    .order('entry_no')
  const { data: cars } = await supabase
    .from('cars')
    .select('id, make, model, model_year, vin, status')
    .eq('owner_party_id', id)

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
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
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
    </>
  )
}
