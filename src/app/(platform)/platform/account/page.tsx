import { getT } from '@/lib/i18n'
import { getPlatform } from '@/lib/platform'
import type { SP } from '@/components/ui'
import { AccountBody } from '../../../(app)/account/body'

export default async function PlatformAccount({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  await getPlatform()
  return <AccountBody sp={await searchParams} back="/platform/account" subtitle={t('حساب إدارة المنصة')} />
}
