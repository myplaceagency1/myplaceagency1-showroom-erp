import Link from 'next/link'
import { getT, tf } from '@/lib/i18n'
import { Badge, Card, Flash, Money, PageHeader, Stat, type SP } from '@/components/ui'
import { fmtDate, fmtMoney } from '@/lib/format'
import { daysTo, getPlatform, getSubscribers, stateLabel, stateTone, type Subscriber } from '@/lib/platform'

/** اللي محتاج تصرف، الأهم الأول */
function why(s: Subscriber): [rank: number, text: string, arg: string] | null {
  if (s.state === 'expired') return [0, 'مقفول من غير تجديد، كان مدفوع لحد {0}', fmtDate(s.paid_until)]
  if (s.state === 'due') return [1, s.paid_until ? 'الاشتراك خلص يوم {0}' : 'متأخر في الدفع', fmtDate(s.paid_until)]
  if (s.state === 'trial_ended') return [2, 'التجربة خلصت يوم {0} وما اشتركش', fmtDate(s.trial_ends_at)]
  if (s.state === 'trial' && s.trial_ends_at && daysTo(s.trial_ends_at) <= 7) return [3, 'التجربة بتخلص يوم {0}', fmtDate(s.trial_ends_at)]
  if (s.state === 'active' && s.paid_until && daysTo(s.paid_until) <= 7) return [4, 'التجديد يوم {0}', fmtDate(s.paid_until)]
  if (!s.owner_email || s.owner_is_admin) return [5, 'مالوش مالك غير حسابك. حدّد مالك المعرض', '']
  return null
}

export default async function PlatformHome({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase } = await getPlatform()
  const now = new Date()
  const ym = (back: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)).toISOString().slice(0, 7)
  const [subs, { data: pays }, { data: demos }] = await Promise.all([
    getSubscribers(),
    supabase.from('subscription_payments').select('amount, paid_at').is('voided_at', null).gte('paid_at', ym(1) + '-01'),
    supabase.from('demo_requests').select('id, name, showroom_name, city, created_at').eq('status', 'new').order('created_at', { ascending: false }).limit(5),
  ])
  const paying = subs.filter((s) => (s.state === 'active' || s.state === 'due') && s.paid_until)
  const mrr = paying.reduce((a, s) => a + Number(s.price ?? 0), 0)
  const got = (m: string) => (pays ?? []).filter((p) => String(p.paid_at).startsWith(m)).reduce((a, p) => a + Number(p.amount), 0)
  const todo = subs.map((s) => ({ s, w: why(s) })).filter((x) => x.w).sort((a, b) => a.w![0] - b.w![0])

  return (
    <>
      <PageHeader title={t('نظرة عامة')} subtitle={tf(t, 'اشتراكات المعارض لحد {0}', fmtDate(now.toISOString()))} />
      <Flash sp={sp} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <div className="col-span-2">
          <Stat lead label={t('الإيراد الشهري من الاشتراكات (ج.م)')} value={fmtMoney(mrr)} hint={tf(t, 'من {0} معرض بيدفع', String(paying.length))} />
        </div>
        <Stat label={t('اتحصّل الشهر ده')} value={<Money v={got(ym(0))} />} hint={tf(t, 'الشهر اللي فات {0}', fmtMoney(got(ym(1))))} href="/platform/payments" />
        <Stat label={t('في فترة تجريبية')} value={subs.filter((s) => s.state === 'trial').length} href="/platform/tenants?state=trial" />
        <div className="col-span-2 lg:col-span-1">
          <Stat label={t('كل المعارض')} value={subs.length} href="/platform/tenants" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card title={t('محتاج منك تصرف')}>
          {!todo.length && <p className="text-sm text-gray-500">{t('مفيش اشتراك محتاج متابعة دلوقتي.')}</p>}
          <ul className="-my-3 divide-y divide-gray-100">
            {todo.map(({ s, w }) => (
              <li key={s.id}>
                <Link href={`/platform/tenants/${s.id}`} className="flex min-h-14 items-center justify-between gap-3 py-3 hover:text-brand-700">
                  <span className="min-w-0">
                    <span className="block font-semibold">{s.name}</span>
                    <span className="block text-sm text-gray-500">{tf(t, w![1], w![2])}</span>
                  </span>
                  <Badge tone={stateTone[s.state]}>{t(stateLabel[s.state])}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card title={t('طلبات جديدة من الموقع')} actions={<Link href="/platform/requests" className="text-sm font-semibold text-brand-700">{t('كل الطلبات')}</Link>}>
          {!demos?.length && <p className="text-sm text-gray-500">{t('مفيش طلبات جديدة.')}</p>}
          <ul className="-my-3 divide-y divide-gray-100">
            {(demos ?? []).map((d) => (
              <li key={d.id} className="py-3 text-sm">
                <span className="block font-semibold">{d.showroom_name || d.name}</span>
                <span className="text-gray-500">{[d.showroom_name && d.name, d.city, fmtDate(d.created_at)].filter(Boolean).join('، ')}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
