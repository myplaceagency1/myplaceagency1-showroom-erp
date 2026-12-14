import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Card, Flash, PageHeader, type SP } from '@/components/ui'
import { ImportOrderForm } from '../form'
import { createImportOrder } from '../actions'

export default async function NewImport({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { allow, supabase, tenantId } = await getContext()
  if (!allow('cars', 'create')) redirect('/imports')
  let d: Record<string, string | null> = { currency: 'USD' }
  if (sp.lead) {
    const { data: lead } = await supabase.from('leads').select('id, party_id, interest').eq('tenant_id', tenantId).eq('id', sp.lead).maybeSingle()
    if (lead) d = { ...d, lead_id: lead.id, customer_party_id: lead.party_id, specs: lead.interest }
  }
  return (
    <>
      <PageHeader title={t('طلب استيراد جديد')} />
      <Flash sp={sp} />
      <Card className="max-w-4xl">
        <ImportOrderForm action={createImportOrder} d={d} submit="حفظ الطلب" />
      </Card>
    </>
  )
}
