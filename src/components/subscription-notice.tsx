import { getT, tf } from '@/lib/i18n'
import { fmtDate } from '@/lib/format'
import { daysTo, type SubState } from '@/lib/platform'

/** شريط الاشتراك جوه المعرض: بيظهر بس لما يكون فيه حاجة لازم تتعرف */
export async function SubscriptionNotice({ state, trial_ends_at, paid_until }: { state: SubState; trial_ends_at: string | null; paid_until: string | null }) {
  const t = await getT()
  const closed = ['trial_ended', 'expired', 'suspended', 'cancelled'].includes(state)
  let text: string | null = null
  if (state === 'trial_ended') text = tf(t, 'الفترة التجريبية خلصت يوم {0}.', fmtDate(trial_ends_at))
  else if (state === 'expired') text = tf(t, 'الاشتراك خلص يوم {0}.', fmtDate(paid_until))
  else if (state === 'suspended') text = t('الاشتراك موقوف.')
  else if (state === 'cancelled') text = t('الاشتراك ملغي.')
  else if (state === 'due') text = paid_until ? tf(t, 'الاشتراك خلص يوم {0}. جدّده خلال أسبوع من التاريخ ده عشان التسجيل ما يقفش.', fmtDate(paid_until)) : t('فيه مبلغ مستحق على الاشتراك.')
  else if (state === 'trial' && trial_ends_at && daysTo(trial_ends_at) <= 7) text = tf(t, 'الفترة التجريبية بتخلص يوم {0}.', fmtDate(trial_ends_at))
  if (!text) return null
  return (
    <div role="status" className={`mb-6 rounded-xl border px-4 py-3 text-sm ${closed ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
      <b>{text}</b> {closed && t('بياناتك كلها موجودة وتقدر تشوفها، بس مش هتقدر تسجل حاجة جديدة لحد التجديد.')}
    </div>
  )
}
