import { PrintButton } from '@/components/print-button'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tm } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Field, Flash, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, str } from '@/lib/form'
import { accountTypeLabel, debitNature } from '@/lib/labels'
import { AccTabs } from '../shared'

async function addAccount(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const parentId = str(fd, 'parent_id')
  const code = str(fd, 'code')
  const name = str(fd, 'name')
  if (!code || !/^\d{2,8}$/.test(code)) flash('/accounting/accounts', 'error', 'كود الحساب لازم يكون أرقام بس')
  if (!name) flash('/accounting/accounts', 'error', 'اكتب اسم الحساب')
  let type = str(fd, 'type') ?? 'expense'
  if (parentId) {
    const { data: p } = await supabase.from('accounts').select('type').eq('id', parentId).single()
    if (p) type = p.type
  }
  const { error } = await supabase.from('accounts').insert({ tenant_id: tenantId, code, name, type, parent_id: parentId })
  if (error) flash('/accounting/accounts', 'error', dbError(error))
  flash('/accounting/accounts', 'ok', 'الحساب اتضاف')
}

type Acc = { id: string; code: string; name: string; type: string; parent_id: string | null; system_key: string | null; is_active: boolean }

export default async function AccountsPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting')) redirect('/dashboard')

  const [{ data: accounts }, { data: totals }] = await Promise.all([
    supabase.from('accounts').select('id, code, name, type, parent_id, system_key, is_active').eq('tenant_id', tenantId).order('code'),
    supabase.rpc('account_totals', { p_tenant: tenantId, p_from: '1900-01-01', p_to: '2999-12-31' }),
  ])
  const list = (accounts ?? []) as Acc[]
  const bal = new Map<string, number>()
  for (const r of (totals ?? []) as { code: string; type: string; debit: number; credit: number }[]) {
    const d = Number(r.debit ?? 0) - Number(r.credit ?? 0)
    bal.set(r.code, debitNature(r.type) ? d : -d)
  }
  // رصيد الحساب الأب = رصيده + أرصدة الفروع
  const children = new Map<string, Acc[]>()
  for (const a of list) if (a.parent_id) children.set(a.parent_id, [...(children.get(a.parent_id) ?? []), a])
  const total = (a: Acc): number => (bal.get(a.code) ?? 0) + (children.get(a.id) ?? []).reduce((s, c) => s + total(c), 0)
  const roots = list.filter((a) => !a.parent_id)
  const types = Object.keys(accountTypeLabel)

  const rows: { a: Acc; depth: number }[] = []
  const walk = (a: Acc, depth: number) => {
    rows.push({ a, depth })
    for (const c of children.get(a.id) ?? []) walk(c, depth + 1)
  }

  return (
    <>
      <PageHeader title={t('الحسابات العامة')} subtitle={t('دليل الحسابات بأرصدتها الحالية. السيستم بيقيد على الحسابات دي تلقائيًا مع كل حركة.')} actions={<PrintButton />} />
      <AccTabs active="/accounting/accounts" />
      <Flash sp={sp} />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          {types.map((type) => {
            const group = roots.filter((a) => a.type === type)
            if (!group.length) return null
            rows.length = 0
            group.forEach((g) => walk(g, 0))
            const groupTotal = group.reduce((s, g) => s + total(g), 0)
            return (
              <Card
                key={type}
                title={tm(t, accountTypeLabel)[type]}
                actions={
                  <span className="text-sm font-semibold">
                    <Money v={groupTotal} />
                  </span>
                }
              >
                <Table head={[t('الكود'), t('اسم الحساب'), t('الرصيد'), '']}>
                  {rows.map(({ a, depth }) => (
                    <tr key={a.id} className={depth === 0 && children.get(a.id)?.length ? 'bg-gray-50 font-semibold' : ''}>
                      <Td className="tabular-nums text-gray-500">{a.code}</Td>
                      <Td>
                        <span style={{ paddingInlineStart: depth * 20 }}>
                          {depth > 0 && <span className="me-1 text-gray-300">└</span>}
                          <Link href={`/accounting/ledger?account=${a.id}`} className="hover:text-brand-700 hover:underline">
                            {t(a.name)}
                          </Link>
                        </span>
                      </Td>
                      <Td>
                        <Money v={total(a)} />
                      </Td>
                      <Td>{a.system_key && <Badge>{t('حساب نظام')}</Badge>}</Td>
                    </tr>
                  ))}
                </Table>
              </Card>
            )
          })}
        </div>

        {allow('accounting', 'create') && (
          <Card title={t('حساب جديد')}>
            <form action={addAccount} className="space-y-3">
              <Field label={t('تحت حساب')} hint={t('لو اخترت حساب أب، النوع بيتاخد منه')}>
                <select name="parent_id" className={inputCls} defaultValue="">
                  <option value="">{t('— حساب رئيسي —')}</option>
                  {list.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {t(a.name)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('نوع الحساب')}>
                <select name="type" className={inputCls} defaultValue="expense">
                  {Object.entries(tm(t, accountTypeLabel)).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('الكود')}>
                <input name="code" required inputMode="numeric" dir="ltr" className={inputCls} placeholder="5910" />
              </Field>
              <Field label={t('اسم الحساب')}>
                <input name="name" required className={inputCls} />
              </Field>
              <SubmitButton>{t('إضافة الحساب')}</SubmitButton>
            </form>
          </Card>
        )}
      </div>
    </>
  )
}
