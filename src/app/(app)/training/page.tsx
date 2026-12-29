import { getLang, getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { PageHeader } from '@/components/ui'
import { TrainingList } from '@/components/training-list'
import { LESSONS } from '@/lib/training'

export default async function Training() {
  const t = await getT()
  const lang = await getLang()
  const { allow } = await getContext()
  const mine = LESSONS.filter((l) => !l.need || allow(...l.need)).map((l) => ({ id: l.id, group: l.group, title: l.title[lang === 'ar' ? 0 : 1], steps: l.steps.length }))
  return (
    <>
      <PageHeader title={t('تدريب على السيستم')} subtitle={t('الدروس اللي تخص شغلك وصلاحياتك. كل درس بيمشي معاك على الشاشة نفسها.')} />
      <TrainingList lessons={mine} />
    </>
  )
}
