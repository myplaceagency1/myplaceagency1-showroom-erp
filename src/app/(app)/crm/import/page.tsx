import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { PageHeader } from '@/components/ui'
import { aiEnabled } from '@/lib/ai/client'
import { todayLocal, addDays } from '@/lib/tz'
import { LeadImporter } from './importer'

export default async function ImportLeads() {
  const t = await getT()
  const { supabase, tenantId, allow, user } = await getContext()
  if (!allow('crm', 'create')) redirect('/crm')
  const { data: staff } = await supabase.rpc('calendar_staff', { p_tenant: tenantId })
  return (
    <>
      <PageHeader
        title={t('استيراد وفلترة ليدز الحملات')}
        subtitle={t('ارفع شيت الليدز واكتب شروطك، والذكاء الاصطناعي يقسمهم مناسب ومش مناسب ويدخل اللي تختاره إدارة العملاء')}
      />
      <LeadImporter
        enabled={aiEnabled()}
        staff={((staff ?? []) as { user_id: string; full_name: string }[]).map((s) => ({ id: s.user_id, name: s.full_name }))}
        me={user.id}
        defaultFollowUp={addDays(todayLocal(), 1)}
      />
    </>
  )
}
