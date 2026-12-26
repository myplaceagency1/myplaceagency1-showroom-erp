import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { listBoxes } from '@/lib/lookups'
import { Card, Field, Flash, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { BoxSelect } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { fmtDate, today } from '@/lib/format'
import { AccTabs } from '../shared'
import { addAsset, runDepreciation } from '../books-actions'

export default async function Assets({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting')) redirect('/dashboard')
  const [{ data: assets }, boxes] = await Promise.all([
    supabase.from('fixed_assets').select('*').eq('tenant_id', tenantId).order('acquired_on'),
    listBoxes(supabase, tenantId),
  ])
  const prevMonth = new Date(Date.UTC(Number(today().slice(0, 4)), Number(today().slice(5, 7)) - 1, 0)).toISOString().slice(0, 7)

  return (
    <>
      <PageHeader title={t('الأصول الثابتة')} subtitle={t('أثاث وأجهزة وعربيات خدمة، وإهلاكها بالقسط الثابت')} />
      <AccTabs active="/accounting/assets" />
      <Flash sp={sp} />
      <Card title={t('الأصول')}>
        <Table head={[t('الأصل'), t('تاريخ الشراء'), t('التكلفة'), t('مجمع الإهلاك'), t('صافي القيمة'), t('مهلك لحد')]} empty={!assets?.length}>
          {(assets ?? []).map((a) => (
            <tr key={a.id}>
              <Td>{a.name}</Td>
              <Td>{fmtDate(a.acquired_on)}</Td>
              <Td><Money v={a.cost} /></Td>
              <Td><Money v={a.accumulated} /></Td>
              <Td><Money v={Number(a.cost) - Number(a.accumulated)} /></Td>
              <Td>{a.depreciated_to ? fmtDate(a.depreciated_to) : '—'}</Td>
            </tr>
          ))}
        </Table>
        {allow('accounting', 'post') && !!assets?.length && (
          <form action={runDepreciation} className="mt-5 flex flex-wrap items-end gap-2 border-t border-gray-100 pt-4">
            <Field label={t('إهلاك لحد شهر')}>
              <input name="month" type="month" defaultValue={prevMonth} max={prevMonth} required className={inputCls} />
            </Field>
            <SubmitButton>{t('ترحيل الإهلاك')}</SubmitButton>
          </form>
        )}
      </Card>
      {allow('accounting', 'create') && (
        <Card title={t('إضافة أصل')} className="mt-6">
          <form action={addAsset} className="grid gap-4 sm:grid-cols-3">
            <Field label={t('اسم الأصل')}><input name="name" required maxLength={120} className={inputCls} /></Field>
            <Field label={t('التكلفة')}><input name="cost" type="number" min={0} step="0.01" required className={inputCls} /></Field>
            <Field label={t('قيمة الخردة')}><input name="salvage" type="number" min={0} step="0.01" defaultValue={0} className={inputCls} /></Field>
            <Field label={t('العمر الإنتاجي بالشهور')}><input name="months" type="number" min={1} max={600} defaultValue={60} required className={inputCls} /></Field>
            <Field label={t('تاريخ الشراء')}><input name="date" type="date" defaultValue={today()} required className={inputCls} /></Field>
            <Field label={t('اتدفع من')} hint={t('سيبها فاضية لو الأصل مملوك من قبل (يتقيد على رأس المال)')}>
              <BoxSelect name="cash_box_id" boxes={boxes} required={false} />
            </Field>
            <div className="sm:col-span-3"><SubmitButton>{t('إضافة')}</SubmitButton></div>
          </form>
        </Card>
      )}
    </>
  )
}
