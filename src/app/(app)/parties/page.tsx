import Link from 'next/link'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, Money, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { partyFlags } from '@/lib/labels'

export default async function PartiesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const { supabase, tenantId } = await getContext()
  let q = supabase.from('party_balances').select('*').eq('tenant_id', tenantId).order('name')
  const type = sp.type
  if (type && partyFlags.some(([k]) => k === type)) q = q.eq(type, true)
  if (sp.q) q = q.ilike('name', `%${sp.q}%`)
  const { data: rows } = await q

  return (
    <>
      <PageHeader
        title="الأطراف"
        subtitle="العملاء والمعارض والموردين وجهات التمويل والسماسرة، بأرصدتهم"
        actions={<LinkButton href="/parties/new">طرف جديد</LinkButton>}
      />
      <Flash sp={sp} />
      <Card>
        <form className="mb-4 flex flex-wrap gap-2">
          <input name="q" defaultValue={sp.q} placeholder="بحث بالاسم" className={`${inputCls} max-w-xs`} />
          <select name="type" defaultValue={type ?? ''} className={`${inputCls} max-w-[12rem]`}>
            <option value="">كل الأطراف</option>
            {partyFlags.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <button className="rounded-lg border border-gray-300 px-4 text-sm">عرض</button>
        </form>
        <Table head={['الاسم', 'التليفون', 'الصفة', 'لينا عنده', 'علينا له', 'الصافي']} empty={!rows?.length}>
          {(rows ?? []).map((r) => {
            const x = r
            return (
              <tr key={r.party_id} className="hover:bg-gray-50">
                <Td>
                  <Link href={`/parties/${r.party_id}`} className="font-semibold text-brand-700">
                    {r.name}
                  </Link>
                </Td>
                <Td className="text-gray-600">
                  <span dir="ltr">{x?.phone ?? '—'}</span>
                </Td>
                <Td>
                  <div className="flex gap-1">
                    {partyFlags
                      .filter(([k]) => x?.[k])
                      .map(([k, l]) => (
                        <Badge key={k}>{l}</Badge>
                      ))}
                  </div>
                </Td>
                <Td>
                  <Money v={r.receivable} />
                </Td>
                <Td>
                  <Money v={r.payable} />
                </Td>
                <Td className="font-semibold">
                  <Money v={r.net_balance} />
                </Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-3 text-xs text-gray-500">الصافي الموجب يعني الطرف مديون للمعرض، والسالب يعني المعرض مديون له.</p>
      </Card>
    </>
  )
}
