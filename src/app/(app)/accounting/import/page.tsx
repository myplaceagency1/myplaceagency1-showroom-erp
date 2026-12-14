import { redirect } from 'next/navigation'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { PageHeader } from '@/components/ui'
import { AccTabs } from '../shared'
import { EntryImporter } from './importer'

export default async function ImportEntries() {
  const t = await getT()
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('accounting', 'create')) redirect('/accounting/journal')
  const [{ data: accounts }, { data: parties }] = await Promise.all([
    supabase.from('accounts').select('code, name').eq('tenant_id', tenantId).order('code'),
    supabase.from('parties').select('name').eq('tenant_id', tenantId).order('name'),
  ])
  return (
    <>
      <PageHeader title={t('الحسابات العامة')} subtitle={t('سجّل قيد يدوي، أو ارفع حسابات المعرض والأرصدة الافتتاحية من شيت إكسيل')} />
      <AccTabs active="/accounting/import" />
      <EntryImporter accounts={(accounts ?? []).map((a) => ({ code: a.code, name: t(a.name) }))} parties={(parties ?? []).map((p) => p.name)} />
    </>
  )
}
