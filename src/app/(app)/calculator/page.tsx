import { getT } from '@/lib/i18n'
import { PageHeader, type SP } from '@/components/ui'
import { LoanCalculator } from '@/components/loan-calculator'

export default async function CalculatorPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  return (
    <>
      <PageHeader title={t('حاسبة التقسيط والفايدة')} subtitle={t('احسب القسط الشهري وإجمالي الفوايد للعميل قبل ما تبعت الطلب لجهة التمويل')} />
      <LoanCalculator initialPrice={sp.price ? Number(sp.price) : undefined} />
    </>
  )
}
