import { allRows } from '@/lib/all-rows'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Stat, Table, Td, type SP } from '@/components/ui'
import { partyFlags } from '@/lib/labels'
import { fmtMoney } from '@/lib/format'

const KINDS = partyFlags.filter(([k]) => ['is_showroom', 'is_supplier', 'is_agent'].includes(k))

export default async function Suppliers({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('parties')) redirect('/dashboard')
  const kind = KINDS.find(([k]) => k === sp.type)?.[0]
  const { data: rows } = await allRows(() => {
    const q = supabase.from('party_balances').select('*').eq('tenant_id', tenantId)
    return (kind ? q.eq(kind, true) : q.or('is_showroom.eq.true,is_supplier.eq.true,is_agent.eq.true')).order('name')
  }, ['party_id'])
  const sum = (sign: 1 | -1) => (rows ?? []).reduce((a, r) => a + Math.max(0, sign * Number(r.net_balance)), 0)
  const tab = (href: string, label: string, on: boolean) => (
    <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`rounded-lg px-4 py-2 text-sm font-medium ${on ? 'bg-brand-600 text-white' : 'border border-gray-300 bg-white text-gray-600'}`}>{label}</Link>
  )
  return (
    <>
      <PageHeader title={t('المعارض والموردين')} subtitle={t('المعارض والموردين والوكلاء اللي بتتعامل معاهم، وصافي حساب كل واحد')} actions={allow('parties', 'create') && <LinkButton href="/parties/new?back=/suppliers">{t('طرف جديد')}</LinkButton>} />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3">
        <Stat label={t('علينا ليهم')} value={fmtMoney(sum(-1))} />
        <Stat label={t('لينا عندهم')} value={fmtMoney(sum(1))} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {tab('/suppliers', t('الكل'), !kind)}
        {KINDS.map(([k, l]) => tab(`/suppliers?type=${k}`, t(l), kind === k))}
      </div>
      <Card>
        <Table head={[t('الاسم'), t('التليفون'), t('الصفة'), t('لينا عنده'), t('علينا له'), t('الصافي')]} empty={!rows?.length}>
          {(rows ?? []).map((r) => (
            <tr key={r.party_id}>
              <Td><Link href={`/parties/${r.party_id}`} className="font-semibold text-brand-700">{r.name}</Link></Td>
              <Td><span dir="ltr">{r.phone ?? '—'}</span></Td>
              <Td><div className="flex gap-1">{KINDS.filter(([k]) => r[k]).map(([k, l]) => <Badge key={k}>{t(l)}</Badge>)}</div></Td>
              <Td><Money v={r.receivable} /></Td>
              <Td><Money v={r.payable} /></Td>
              <Td className="font-semibold"><Money v={r.net_balance} /></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}
