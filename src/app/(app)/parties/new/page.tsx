import { getT } from '@/lib/i18n'
import { Card, Flash, PageHeader, type SP } from '@/components/ui'
import { PartyForm } from '@/components/party-form'
import { createParty } from '../actions'

export default async function NewParty({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  return (
    <>
      <PageHeader title={t('طرف جديد')} />
      <Flash sp={sp} />
      <Card className="max-w-3xl">
        <PartyForm action={createParty} defaults={sp.as ? [sp.as] : ['is_customer']} back={sp.back} submit={t('حفظ')} />
      </Card>
    </>
  )
}
