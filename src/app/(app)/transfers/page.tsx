import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { listBranches } from '@/lib/lookups'
import { Badge, Card, Field, Flash, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { fmtDate } from '@/lib/format'
import { transferStatus } from '@/lib/car-cycle'
import { closeTransfer, sendTransfer } from '../cars/cycle-actions'

type Row = { id: string; status: keyof typeof transferStatus; notes: string | null; sent_at: string; closed_at: string | null; sent_by: string; closed_by: string | null; from_branch: string; to_branch: string; car: { id: string; make: string; model: string; model_year: number | null; vin: string } | null }

export default async function Transfers({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('cars')) redirect('/dashboard')
  const [active, { data: allBranches }, { data: cars }, { data: rows }, { data: members }] = await Promise.all([
    listBranches(supabase, tenantId),
    supabase.from('branches').select('id, name').eq('tenant_id', tenantId),
    supabase.from('cars').select('id, make, model, model_year, vin, branch_id').eq('tenant_id', tenantId).in('status', ['draft', 'available', 'reserved', 'in_maintenance']).order('make').limit(1000),
    supabase.from('car_transfers').select('*, car:cars!car_transfers_tenant_id_car_id_fkey(id, make, model, model_year, vin)').eq('tenant_id', tenantId).order('sent_at', { ascending: false }).limit(200),
    supabase.rpc('team_members', { p_tenant: tenantId }),
  ])
  const list = (rows ?? []) as unknown as Row[]
  const open = list.filter((r) => r.status === 'sent')
  const moving = new Set(open.map((r) => r.car?.id))
  const branch = (id: string) => (allBranches ?? []).find((b) => b.id === id)?.name ?? '—'
  const person = (id: string | null) => ((members ?? []) as { user_id: string; full_name: string }[]).find((m) => m.user_id === id)?.full_name ?? '—'
  const carLink = (r: Row) => r.car && <Link href={`/cars/${r.car.id}`} className="font-semibold text-brand-700">{r.car.make} {r.car.model} {r.car.model_year ?? ''}</Link>
  const canEdit = allow('cars', 'edit')

  return (
    <>
      <PageHeader title={t('النقل بين الفروع')} subtitle={t('العربية بتفضل على فرعها لحد ما الفرع التاني يأكد استلامها')} />
      <Flash sp={sp} />
      <Card title={t('عربيات في الطريق')} className="mb-6">
        {open.length ? (
          <ul className="-my-3 divide-y divide-gray-100">
            {open.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  {carLink(r)}
                  <div className="mt-1 text-gray-600">{t('من')} {branch(r.from_branch)} {t('إلى')} {branch(r.to_branch)}</div>
                  <div className="text-xs text-gray-500">{fmtDate(r.sent_at)} · {person(r.sent_by)}{r.notes && ` · ${r.notes}`}</div>
                </div>
                {canEdit && (
                  <div className="flex gap-2">
                    {([['received', 'تأكيد الوصول', 'primary'], ['cancelled', 'إلغاء النقل', 'secondary']] as const).map(([how, l, v]) => (
                      <form key={how} action={closeTransfer}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="how" value={how} />
                        <SubmitButton variant={v}>{t(l)}</SubmitButton>
                      </form>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-500">{t('مفيش عربيات في الطريق')}</p>
        )}
      </Card>
      {canEdit && (
        <Card title={t('إذن نقل جديد')} className="mb-6">
          {active.length < 2 ? (
            <p className="text-sm text-gray-600">{t('النقل محتاج فرعين على الأقل.')} {allow('settings', 'edit') && <Link href="/settings" className="font-semibold text-brand-700">{t('إضافة فرع')}</Link>}</p>
          ) : (
            <form action={sendTransfer} className="grid gap-4 sm:grid-cols-2">
              <Field label={t('العربية')}>
                <select name="car_id" required defaultValue={sp.car ?? ''} className={inputCls}>
                  <option value="">{t('اختار العربية')}</option>
                  {(cars ?? []).filter((c) => !moving.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.make} {c.model} {c.model_year ?? ''} · {c.vin} · {branch(c.branch_id)}</option>)}
                </select>
              </Field>
              <Field label={t('تتنقل لفرع')}>
                <select name="to_branch" required className={inputCls}>
                  <option value="">{t('اختار الفرع')}</option>
                  {active.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
              <Field label={t('ملاحظات')}><input name="notes" maxLength={500} className={inputCls} /></Field>
              <div className="self-end"><SubmitButton>{t('إرسال العربية')}</SubmitButton></div>
            </form>
          )}
        </Card>
      )}
      <Card title={t('سجل النقل')}>
        <Table head={[t('التاريخ'), t('العربية'), t('من'), t('إلى'), t('الحالة'), t('اتقفل بواسطة')]} empty={list.length === open.length}>
          {list.filter((r) => r.status !== 'sent').map((r) => (
            <tr key={r.id}>
              <Td>{fmtDate(r.sent_at)}</Td>
              <Td>{carLink(r)}</Td>
              <Td>{branch(r.from_branch)}</Td>
              <Td>{branch(r.to_branch)}</Td>
              <Td><Badge tone={r.status === 'received' ? 'green' : 'gray'}>{t(transferStatus[r.status])}</Badge></Td>
              <Td>{person(r.closed_by)}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
