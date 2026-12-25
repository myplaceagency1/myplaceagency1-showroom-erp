import { getLang, getT, tf } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import type { SP } from '@/components/ui'
import { AccountBody } from './body'

export default async function AccountPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const { roleName, tenantName } = await getContext()
  return <AccountBody sp={await searchParams} back="/account" subtitle={tf(t, '{0} في {1}', (lang === 'en' ? roleName?.name_en : roleName?.name_ar) ?? '', tenantName)} />
}
