import { getT } from '@/lib/i18n'

/** شكل الصفحة وهي بتحمّل: بيظهر أول ما المستخدم يدوس، بدل ما الشاشة تفضل واقفة على القديمة */
export default async function Loading() {
  const t = await getT()
  return (
    <div role="status" className="motion-safe:animate-pulse">
      <span className="sr-only">{t('جاري التحميل')}</span>
      <div className="mb-6 h-8 w-56 rounded-lg bg-gray-200" />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-gray-200" />
        ))}
      </div>
      <div className="space-y-3 rounded-xl border border-gray-200 p-4">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-9 rounded bg-gray-200" />
        ))}
      </div>
    </div>
  )
}
