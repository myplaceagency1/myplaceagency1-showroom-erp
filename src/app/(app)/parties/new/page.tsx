import { Card, Flash, PageHeader, type SP } from '@/components/ui'
import { PartyForm } from '@/components/party-form'
import { createParty } from '../actions'

export default async function NewParty({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  return (
    <>
      <PageHeader title="طرف جديد" />
      <Flash sp={sp} />
      <Card className="max-w-3xl">
        <PartyForm action={createParty} defaults={sp.as ? [sp.as] : ['is_customer']} back={sp.back} submit="حفظ" />
      </Card>
    </>
  )
}
