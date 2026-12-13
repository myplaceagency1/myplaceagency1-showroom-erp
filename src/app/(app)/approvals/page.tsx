import { getT, tf } from '@/lib/i18n'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { expenseLabel, methodLabel, saleTypeLabel } from '@/lib/labels'
import { fmtDate } from '@/lib/format'
import { dbError, flash, str } from '@/lib/form'

async function approvePayment(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const { error } = await supabase.rpc('post_payment', { p_id: str(fd, 'id') })
  if (error) flash('/approvals', 'error', dbError(error))
  flash('/approvals', 'ok', str(fd, 'direction') === 'in' ? 'اتأكد استلام المبلغ في الخزنة' : 'اتعتمد الصرف')
}

async function rejectPayment(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const { error } = await supabase.rpc('reject_payment', { p_id: str(fd, 'id'), p_reason: str(fd, 'reason') })
  if (error) flash('/approvals', 'error', dbError(error))
  flash('/approvals', 'ok', 'اترفضت الحركة')
}

async function approveDoc(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const kind = str(fd, 'kind')
  const fn = kind === 'sale' ? 'post_sale' : kind === 'purchase' ? 'post_purchase' : 'post_car_expense'
  const { error } = await supabase.rpc(fn, { p_id: str(fd, 'id') })
  if (error) flash('/approvals', 'error', dbError(error))
  flash('/approvals', 'ok', 'اتعتمد المستند')
}

type Pay = {
  id: string
  direction: 'in' | 'out'
  amount: number
  method: string
  payment_date: string
  against: string
  notes: string | null
  reference: string | null
  created_by: string | null
  created_at: string
  sale_id: string | null
  car_id: string | null
  reservation_id: string | null
  party: { id: string; name: string } | null
  box: { name: string } | null
  account: { name: string } | null
}

export default async function ApprovalsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('payments', 'post') && !allow('sales', 'post') && !allow('purchases', 'post') && !allow('expenses', 'post'))
    redirect('/dashboard')

  const [{ data: pays }, { data: sales }, { data: purchases }, { data: expenses }, { data: people }] = await Promise.all([
    supabase
      .from('payments')
      .select('*, party:parties!payments_tenant_id_party_id_fkey(id, name), box:cash_boxes!payments_tenant_id_cash_box_id_fkey(name), account:accounts!payments_tenant_id_expense_account_id_fkey(name)')
      .eq('tenant_id', tenantId)
      .eq('status', 'draft')
      .order('created_at'),
    allow('sales', 'post')
      ? supabase
          .from('sales')
          .select('id, sale_date, sale_type, sale_price, created_by, car:cars!sales_tenant_id_car_id_fkey(make, model, vin), customer:parties!sales_tenant_id_customer_party_id_fkey(name)')
          .eq('tenant_id', tenantId)
          .eq('status', 'draft')
      : Promise.resolve({ data: [] }),
    allow('purchases', 'post')
      ? supabase
          .from('car_purchases')
          .select('id, purchase_date, price, created_by, car:cars!car_purchases_tenant_id_car_id_fkey(id, make, model), seller:parties!car_purchases_tenant_id_seller_party_id_fkey(name)')
          .eq('tenant_id', tenantId)
          .eq('status', 'draft')
      : Promise.resolve({ data: [] }),
    allow('expenses', 'post')
      ? supabase
          .from('car_expenses')
          .select('id, expense_date, category, amount, notes, created_by, car:cars!car_expenses_tenant_id_car_id_fkey(id, make, model)')
          .eq('tenant_id', tenantId)
          .eq('status', 'draft')
      : Promise.resolve({ data: [] }),
    supabase.from('profiles').select('id, full_name'),
  ])
  const who = new Map((people ?? []).map((p) => [p.id, p.full_name]))
  const rows = (pays ?? []) as unknown as Pay[]
  const receipts = rows.filter((p) => p.direction === 'in')
  const disbursements = rows.filter((p) => p.direction === 'out')
  const canPay = allow('payments', 'post')

  const payTable = (list: Pay[], kind: 'in' | 'out') => (
    <Table head={[t('التاريخ'), kind === 'in' ? t('من') : t('لـ'), t('المبلغ'), t('الخزنة'), t('البيان'), t('سجلها'), '']} empty={!list.length}>
      {list.map((p) => (
        <tr key={p.id} className="align-top">
          <Td>{fmtDate(p.payment_date)}</Td>
          <Td>
            {p.party ? (
              <Link href={`/parties/${p.party.id}`} className="text-brand-700">
                {p.party.name}
              </Link>
            ) : (
              <Badge>{p.account?.name}</Badge>
            )}
          </Td>
          <Td className="font-semibold">
            <Money v={p.amount} />
            <div className="text-xs font-normal text-gray-500">{t(methodLabel[p.method])}</div>
          </Td>
          <Td>{p.box?.name}</Td>
          <Td className="max-w-[16rem] whitespace-normal text-gray-600">
            {p.notes}
            {p.reference && <div className="text-xs">{t('مرجع:')} {p.reference}</div>}
            {p.sale_id && (
              <Link href={`/sales/${p.sale_id}`} className="block text-xs text-brand-700">
                {t('البيع المرتبط')}
              </Link>
            )}
            {p.reservation_id && <div className="text-xs">{t('عربون حجز')}</div>}
          </Td>
          <Td className="text-gray-600">
            {who.get(p.created_by ?? '') || '—'}
            <div className="text-xs">{fmtDate(p.created_at)}</div>
          </Td>
          <Td>
            {canPay && (
              <div className="flex flex-col gap-2">
                <form action={approvePayment}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="direction" value={p.direction} />
                  <SubmitButton className="w-full">{kind === 'in' ? t('تأكيد الاستلام') : t('اعتماد الصرف')}</SubmitButton>
                </form>
                <form action={rejectPayment} className="flex gap-1">
                  <input type="hidden" name="id" value={p.id} />
                  <input name="reason" required placeholder={t('سبب الرفض')} className={`${inputCls} py-1 text-xs`} />
                  <SubmitButton variant="danger" className="px-2 py-1 text-xs">
                    {t('رفض')}
                  </SubmitButton>
                </form>
              </div>
            )}
          </Td>
        </tr>
      ))}
    </Table>
  )

  const docRow = (kind: string, id: string, date: string, title: React.ReactNode, amount: number, by: string | null, href: string) => (
    <tr key={kind + id}>
      <Td>{fmtDate(date)}</Td>
      <Td>
        <Link href={href} className="text-brand-700">
          {title}
        </Link>
      </Td>
      <Td className="font-semibold">
        <Money v={amount} />
      </Td>
      <Td className="text-gray-600">{who.get(by ?? '') || '—'}</Td>
      <Td>
        <form action={approveDoc}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <SubmitButton variant="secondary">{t('اعتماد')}</SubmitButton>
        </form>
      </Td>
    </tr>
  )
  const docs = [
    ...(sales ?? []).map((s) => {
      const car = s.car as unknown as { make: string; model: string }
      return docRow('sale', s.id, s.sale_date, tf(t, 'بيع {0} لـ {1} ({2})', `${car.make} ${car.model}`, (s.customer as unknown as { name: string }).name, t(saleTypeLabel[s.sale_type])), s.sale_price, s.created_by, `/sales/${s.id}`)
    }),
    ...(purchases ?? []).map((p) => {
      const car = p.car as unknown as { id: string; make: string; model: string }
      return docRow('purchase', p.id, p.purchase_date, tf(t, 'شراء {0} من {1}', `${car.make} ${car.model}`, (p.seller as unknown as { name: string }).name), p.price, p.created_by, `/cars/${car.id}`)
    }),
    ...(expenses ?? []).map((e) => {
      const car = e.car as unknown as { id: string; make: string; model: string }
      return docRow('expense', e.id, e.expense_date, tf(t, '{0} على {1}', t(expenseLabel[e.category]), `${car.make} ${car.model}`), e.amount, e.created_by, `/cars/${car.id}`)
    }),
  ]

  return (
    <>
      <PageHeader
        title={t('اعتماد المستندات')}
        subtitle={t('أي فلوس بيسجلها موظف ما بتدخلش الحسابات غير لما المدير أو المحاسب يأكدها')}
      />
      <Flash sp={sp} />
      <div className="space-y-6">
        <Card title={tf(t, 'مبالغ مستنية تأكيد الاستلام ({0})', receipts.length)}>{payTable(receipts, 'in')}</Card>
        <Card title={tf(t, 'طلبات صرف مستنية اعتماد ({0})', disbursements.length)}>{payTable(disbursements, 'out')}</Card>
        {docs.length > 0 && (
          <Card title={tf(t, 'مستندات تانية مستنية اعتماد ({0})', docs.length)}>
            <Table head={[t('التاريخ'), t('المستند'), t('المبلغ'), t('سجله'), '']}>{docs}</Table>
          </Card>
        )}
      </div>
    </>
  )
}
