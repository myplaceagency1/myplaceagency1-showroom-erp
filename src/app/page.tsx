import { LogoMark } from '@/components/logo'
import { annualPrice } from '@/lib/pricing'
import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { PHOTOS } from '@/components/landing/photos'
import '@fontsource-variable/alexandria'
import '@/components/landing/landing.css'
import { getLang, getT } from '@/lib/i18n'
import { MSA } from '@/components/landing/ar-msa'
import { getTheme } from '@/lib/theme'
import { createClient } from '@/lib/supabase/server'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { SubmitButton } from '@/components/submit'
import { Icon } from '@/components/landing/icon'
import { Car } from '@/components/landing/car'
import { LandingMotion } from '@/components/landing/motion'
import { requestDemo } from '@/components/landing/actions'
import {
  AUDIENCE,
  BRAND,
  DAY,
  FAQ,
  FEATURES,
  FLOW,
  MAKES,
  NAV_LINKS,
  PLANS,
  ROLES,
  SECURITY,
  STATS,
  STEPS,
} from '@/components/landing/data'

/** العربي في الصفحة دي فصحى، والإنجليزي من القاموس العادي */
async function landingT(): Promise<T> {
  const lang = await getLang()
  const base = await getT()
  return lang === 'ar' ? (s: string) => MSA[s] ?? s : base
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await landingT()
  const lang = await getLang()
  return {
    title: `${BRAND[lang]} — ${t('سيستم إدارة معارض العربيات')}`,
    description: t('المخزون والحسابات والعملاء والمواعيد والمرتبات لمعرض العربيات في سيستم واحد، بالعربي والإنجليزي.'),
  }
}

type T = (s: string) => string

const field =
  'w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-ignite-500 focus:ring-2 focus:ring-ignite-100'
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-ignite-500 px-6 py-3 font-semibold text-white shadow-lg shadow-ignite-500/25 hover:bg-ignite-600'

export default async function Landing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const t = await landingT()
  const lang = await getLang()
  const theme = await getTheme()
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const brand = BRAND[lang]
  // الأسعار من إدارة المنصة، ولو مقدرناش نقراها بتظهر الأسعار الثابتة
  const { data: dbPlans } = await supabase.rpc('public_plans')
  const prices = new Map(
    ((dbPlans ?? []) as { name: string; monthly_price: number; annual_discount: number; annual_published: boolean }[]).map((x) => [x.name, x]),
  )
  const hasAnnual = [...prices.values()].some((x) => x.annual_published)
  const annual = hasAnnual && sp.billing === 'annual'
  const num = (n: number) => Number(n).toLocaleString('en')
  const startHref = user ? '/dashboard' : '/signup'
  const startLabel = t(user ? 'ادخل على السيستم' : 'ابدأ تجربتك المجانية')

  return (
    <div className="lp min-h-screen overflow-x-clip bg-white">
      <LandingMotion />

      {/* الشريط العلوي */}
      <header className="sticky top-0 z-40 border-b border-gray-200/70 bg-[var(--surface)]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Logo brand={brand} />
          <nav className="hidden items-center gap-1 text-sm text-gray-600 md:flex">
            {NAV_LINKS.map(([href, label]) => (
              <a key={href} href={href} className="rounded-lg px-3 py-1.5 transition hover:bg-gray-100 hover:text-gray-900">
                {t(label)}
              </a>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <ThemeSwitch initial={theme} compact />
            </div>
            <LangSwitch className="hidden sm:block" />
            {!user && (
              <Link href="/login" className="hidden rounded-xl px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 sm:block">
                {t('تسجيل الدخول')}
              </Link>
            )}
            <Link href={startHref} className="rounded-xl bg-ignite-500 px-4 py-2 text-sm font-semibold text-white hover:bg-ignite-600">
              {t(user ? 'ادخل على السيستم' : 'جرّب مجانًا')}
            </Link>
          </div>
        </div>
      </header>

      {/* الواجهة: صالة عرض والعربية تحت الكشاف */}
      <section data-stage className="lp-stage relative overflow-hidden bg-[#08090b] text-white">
        <div className="lp-spotlight" aria-hidden />
        <div
          aria-hidden
          className="absolute inset-0 opacity-[.35]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 1px, transparent 1px 120px), linear-gradient(180deg, #0d0f13, #08090b 60%)',
          }}
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-6 px-4 pt-14 pb-10 sm:px-6 lg:grid-cols-[1fr_1.15fr] lg:pt-20 lg:pb-16">
          <div className="relative z-10">
            <span data-reveal className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-300">
              <span className="lp-pulse h-1.5 w-1.5 rounded-full bg-ignite-400" />
              {t('للمعارض الجديد والمستعمل والأمانات')}
            </span>
            <h1 data-reveal style={{ ['--d' as string]: 1 }} className="mt-5 text-4xl leading-[1.25] font-extrabold sm:text-5xl lg:text-[3.3rem]">
              {t('معرضك كله في سيستم واحد')}
              <span className="mt-1 block text-ignite-400">{t('من دخول العربية لحد آخر جنيه')}</span>
            </h1>
            <p data-reveal style={{ ['--d' as string]: 2 }} className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-400">
              {t('المخزون والحسابات والعملاء والمواعيد والمرتبات والعمولات، بصلاحيات لكل موظف، وموافقة على كل جنيه بيدخل أو يخرج من الخزنة.')}
            </p>
            <div data-reveal style={{ ['--d' as string]: 3 }} className="mt-8 flex flex-wrap gap-3">
              <Link data-magnet href={startHref} className={btnPrimary}>
                {startLabel}
                <Icon name="arrow" className="h-4 w-4 rtl:rotate-180" />
              </Link>
              <a data-magnet href="#demo" className="inline-flex items-center rounded-xl border border-white/20 px-6 py-3 font-semibold text-white hover:bg-white/10">
                {t('اطلب عرض تجريبي')}
              </a>
            </div>
            <p data-reveal style={{ ['--d' as string]: 4 }} className="mt-4 text-sm text-zinc-500">
              {t('من غير كارت · تقدر تلغي في أي وقت · عربي وإنجليزي')}
            </p>
          </div>

          <div className="relative h-[22rem] sm:h-[26rem] lg:h-[30rem]">
            {/* صورة حقيقية من صالة العرض بتتحرك مع الماوس */}
            <div className="lp-car absolute inset-[3%] overflow-hidden rounded-[2rem] border border-white/10 shadow-[0_40px_80px_rgba(0,0,0,.55)]">
              <Image src={PHOTOS.hero.src} alt={t(PHOTOS.hero.alt)} fill priority sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover" />
              <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,9,11,0)_45%,rgba(8,9,11,.75))]" />
              <div aria-hidden className="absolute inset-0 rounded-[2rem] ring-1 ring-inset ring-white/10" />
            </div>
            {/* تيكت السعر */}
            <div className="lp-tag lp-float absolute top-[0%] start-[0%] rounded-2xl border border-white/10 bg-white/[.06] px-4 py-3 text-sm shadow-2xl backdrop-blur-md">
              <div className="text-xs text-zinc-400">{t('سعر البيع')}</div>
              <div className="font-bold tabular-nums" dir="ltr">
                1,250,000 {t('ج.م')}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {t('متاحة · في المعرض من 12 يوم')}
              </div>
            </div>
            <div className="lp-tag-2 absolute top-[10%] end-[2%] hidden rounded-2xl border border-white/10 bg-white/[.06] px-4 py-3 text-sm shadow-2xl backdrop-blur-md sm:block">
              <div className="text-xs text-zinc-400">{t('الربح المتوقع')}</div>
              <div className="font-bold text-emerald-400 tabular-nums" dir="ltr">
                +86,500
              </div>
              <div className="text-xs text-zinc-500">{t('بعد مصاريف التجهيز')}</div>
            </div>
          </div>
        </div>
        {/* الطريق */}
        <div aria-hidden className="relative h-10 border-t border-white/5 bg-[#0e1014]">
          <div className="lp-lanes absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2" />
        </div>
      </section>

      {/* ماركات وأنواع معارض بتلف */}
      <section className="border-b border-gray-200 bg-gray-50 py-5">
        <div className="lp-marquee overflow-hidden" dir="ltr">
          <div className="lp-marquee-track gap-10 text-lg font-bold tracking-wide text-gray-400">
            {[...MAKES, ...MAKES].map((m, i) => (
              <span key={i} className="flex items-center gap-10 whitespace-nowrap">
                {m}
                <span className="h-1.5 w-1.5 rounded-full bg-gray-300" />
              </span>
            ))}
          </div>
        </div>
        <div className="mx-auto mt-4 flex max-w-7xl flex-wrap items-center justify-center gap-2 px-4 text-sm text-gray-600">
          <span className="font-semibold text-gray-800">{t('مناسب لـ')}</span>
          {AUDIENCE.map((a) => (
            <span key={a} className="rounded-full border border-gray-200 bg-white px-3 py-1">
              {t(a)}
            </span>
          ))}
        </div>
      </section>

      {/* المميزات */}
      <section id="features" className="scroll-mt-20 py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead
            kicker={t('المميزات')}
            title={t('كل اللي المعرض محتاجه، من غير شيتات ولا دفاتر')}
            sub={t('كل قسم مربوط بالتاني: البيعة بتعمل القيد، والعربون بيقفل العربية، والعمولة بتتحسب من الربح لوحدها.')}
          />
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <div
                key={f.title}
                data-spot
                data-reveal
                style={{ ['--d' as string]: i % 3 }}
                className="group rounded-2xl border border-gray-200 bg-white p-6 transition hover:-translate-y-1"
              >
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-ignite-50 text-ignite-600 transition group-hover:scale-110 group-hover:bg-ignite-500 group-hover:text-white">
                  <Icon name={f.icon} />
                </span>
                <h3 className="mt-5 text-lg font-bold">{t(f.title)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{t(f.body)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* السيستم من جوه: لوحة بتميل مع الماوس */}
      {/* من صالة العرض لتسليم المفتاح: صور حقيقية */}
      <section className="pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead kicker={t('على أرض المعرض')} title={t('معمول لشغل الصالة الحقيقي، مش للمكتب بس')} sub={t('البياع بيسجل العميل والمكالمة من موبايله، والمحاسب بيعتمد الفلوس من مكتبه، والمدير شايف كل حاجة في نفس اللحظة.')} />
          <div className="mt-12 grid gap-4 lg:grid-cols-3 lg:grid-rows-2">
            {(
              [
                [PHOTOS.showroom, 'المخزون كله قدامك', 'كل عربية بتكلفتها ومصاريفها وأيامها في المعرض وربحها المتوقع.', 'lg:col-span-2 lg:row-span-2 min-h-[20rem] lg:min-h-[34rem]'],
                [PHOTOS.deal, 'البيعة بتتقفل صح', 'فاتورة وعقد وقيد في الحسابات تلقائيًا، كاش أو تقسيط أو تمويل بنكي.', 'min-h-[16rem]'],
                [PHOTOS.handover, 'تسليم من غير لخبطة', 'المفتاح مايتسلمش غير لما الفلوس تتحصل والمستند يتعتمد.', 'min-h-[16rem]'],
              ] as const
            ).map(([ph, title, body, cls], i) => (
              <figure key={title} data-reveal style={{ ['--d' as string]: i }} className={`group relative overflow-hidden rounded-3xl bg-gray-900 ${cls}`}>
                <Image src={ph.src} alt={t(ph.alt)} fill sizes={i === 0 ? '(min-width: 1024px) 66vw, 100vw' : '(min-width: 1024px) 33vw, 100vw'} className="object-cover transition duration-700 group-hover:scale-[1.04]" />
                <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,rgba(0,0,0,.78))]" />
                <figcaption className="absolute inset-x-0 bottom-0 p-6 text-white">
                  <div className="text-lg font-bold">{t(title)}</div>
                  <p className="mt-1 max-w-md text-sm text-zinc-300">{t(body)}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-[#08090b] py-24 text-white">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(50rem_24rem_at_50%_0%,rgba(238,27,49,.18),transparent)]" />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div data-reveal className="mx-auto max-w-2xl text-center">
            <span className="text-sm font-semibold text-ignite-400">{t('من جوه السيستم')}</span>
            <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">{t('صباح الخير، دي أرقام معرضك النهارده')}</h2>
            <p className="mt-4 text-lg text-zinc-400">{t('حرّك الماوس على اللوحة، ده نفس اللي هتشوفه أول ما تدخل.')}</p>
          </div>
          <div data-reveal className="mt-12">
            <DashboardMock t={t} />
          </div>
        </div>
      </section>

      {/* رحلة العربية على الطريق */}
      <section id="how" className="scroll-mt-20 bg-gray-50 py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead kicker={t('دورة الشغل')} title={t('من أول ما العربية تدخل لحد ما فلوسها تتحصل')} />
          <div data-road className="mt-16">
            <div className="relative mb-8 hidden h-16 lg:block">
              <div className="absolute inset-x-0 bottom-2 h-3 rounded-full bg-gray-200" />
              <div className="lp-road-fill absolute bottom-2 h-3 rounded-full bg-ignite-500 ltr:left-0 rtl:right-0" />
              <div className="lp-road-car absolute bottom-0 w-28">
                <Car id="road" className="w-full" />
              </div>
            </div>
            <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {FLOW.map(([title, body], i) => (
                <li
                  key={title}
                  data-spot
                  data-reveal
                  style={{ ['--d' as string]: i }}
                  className="lp-stop rounded-2xl border border-gray-200 bg-white p-5 hover:-translate-y-1"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-gray-900 text-xs font-bold text-white tabular-nums dark:bg-gray-100 dark:text-gray-900">
                    {i + 1}
                  </span>
                  <h3 className="mt-3 font-bold">{t(title)}</h3>
                  <p className="mt-1 text-sm text-gray-600">{t(body)}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* الصلاحيات والأمان */}
      <section className="py-24">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div data-reveal>
            <SectionHead
              align="start"
              kicker={t('الصلاحيات والخصوصية')}
              title={t('كل واحد يشوف اللي يخصه بس')}
              sub={t('البائع يسجل البيعة والعربون، والمحاسب يرحّل، والمدير يوافق، والمالك يشوف كل حاجة. وتقدر تعمل دور جديد بالصلاحيات اللي تحددها.')}
            />
            <ul className="mt-8 space-y-3">
              {SECURITY.map((s) => (
                <li key={s} className="flex gap-3 text-gray-700">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-green-50 text-green-700">
                    <Icon name="check" className="h-4 w-4" />
                  </span>
                  {t(s)}
                </li>
              ))}
            </ul>
          </div>
          <div data-tilt="6" data-reveal className="relative rounded-3xl border border-gray-200 bg-gray-50 p-6 sm:p-8">
            <div className="lp-glare" />
            <div className="mb-5 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-ignite-500 text-white">
                <Icon name="lock" className="h-5 w-5" />
              </span>
              <div>
                <div className="font-bold">{t('أدوار جاهزة من أول يوم')}</div>
                <div className="text-sm text-gray-500">{t('وتقدر تعدل صلاحيات أي دور')}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {ROLES.map((r, i) => (
                <span
                  key={r}
                  className={`rounded-full border px-3 py-1.5 text-sm transition hover:-translate-y-0.5 hover:border-ignite-500 ${
                    i === 0 ? 'border-ignite-500 bg-ignite-50 font-semibold text-ignite-700' : 'border-gray-200 bg-white text-gray-700'
                  }`}
                >
                  {t(r)}
                </span>
              ))}
            </div>
            <div className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white text-sm">
              {(
                [
                  ['البائع', ['عرض', 'إضافة'], ['ترحيل', 'مسح']],
                  ['المحاسب', ['عرض', 'إضافة', 'ترحيل'], ['مسح']],
                  ['المدير العام', ['عرض', 'إضافة', 'تعديل', 'ترحيل'], []],
                ] as [string, string[], string[]][]
              ).map(([role, yes, no]) => (
                <div key={role} className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 last:border-0">
                  <span className="w-28 font-semibold">{t(role)}</span>
                  {yes.map((a) => (
                    <span key={a} className="rounded-md bg-green-50 px-2 py-0.5 text-xs text-green-700">
                      ✓ {t(a)}
                    </span>
                  ))}
                  {no.map((a) => (
                    <span key={a} className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-400 line-through">
                      {t(a)}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* أرقام بتعدّ */}
      <section className="relative overflow-hidden bg-ignite-500 text-white">
        <div aria-hidden className="lp-lanes absolute inset-x-0 top-3 h-[2px] opacity-40" />
        <div aria-hidden className="lp-lanes absolute inset-x-0 bottom-3 h-[2px] opacity-40" />
        <div className="relative mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-14 text-center sm:px-6 lg:grid-cols-4">
          {STATS.map(([n, l]) => (
            <div key={l}>
              <div data-count={n} className="text-5xl font-extrabold tabular-nums">
                {n}
              </div>
              <div className="mt-1 text-sm text-white/85">{t(l)}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ابدأ في ٣ خطوات */}
      <section className="py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead kicker={t('إزاي تبدأ')} title={t('شغّال في نفس اليوم، في 3 خطوات')} />
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {STEPS.map(([title, body], i) => (
              <div key={title} data-spot data-reveal style={{ ['--d' as string]: i }} className="group rounded-2xl border border-gray-200 bg-white p-7">
                <span className="text-5xl font-extrabold text-gray-200 tabular-nums transition group-hover:text-ignite-500">0{i + 1}</span>
                <h3 className="mt-3 text-lg font-bold">{t(title)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{t(body)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* يوم في معرضك: الساعة بتتغير مع النزول */}
      <section className="bg-gray-50 py-24">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.3fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead align="start" kicker={t('يوم في معرضك')} title={t('كل واحد عارف دوره، وكل جنيه متسجل')} />
            <div className="mt-8 hidden rounded-3xl border border-white/10 bg-[#08090b] p-8 text-white shadow-2xl shadow-ignite-500/10 lg:block">
              <div className="text-xs text-zinc-500">{t('الساعة دلوقتي في المعرض')}</div>
              <div data-clock dir="ltr" className="mt-2 text-6xl font-extrabold text-ignite-400 tabular-nums">
                {DAY[0][0]}
              </div>
              <div data-clock-who className="mt-2 text-zinc-300">
                {t(DAY[0][1])}
              </div>
              <p className="mt-6 text-sm text-zinc-500">{t('كمّل نزول ↓')}</p>
            </div>
          </div>
          <ol data-day className="relative space-y-10 ps-10">
            <span aria-hidden className="absolute inset-y-0 start-[11px] w-0.5 rounded-full bg-gray-200" />
            <span aria-hidden className="lp-day-fill absolute top-0 start-[11px] w-0.5 rounded-full bg-ignite-500" />
            {DAY.map(([time, who, what]) => (
              <li key={time} data-time={time} data-who={t(who)} className="relative">
                <span className="lp-dot absolute -start-10 top-1.5 h-6 w-6 rounded-full border-4 border-gray-50 bg-gray-300" />
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span dir="ltr" className="text-xl font-bold text-ignite-600 tabular-nums">
                    {time}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-sm font-semibold text-gray-800 shadow-sm">{t(who)}</span>
                </div>
                <p className="mt-2 text-lg text-gray-700">{t(what)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* الأسعار */}
      <section id="pricing" className="scroll-mt-20 py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead kicker={t('الأسعار')} title={t('باقات على قد معرضك')} sub={t('كل الباقات فيها فترة تجريبية مجانية، والأسعار شاملة التحديثات.')} />
          {hasAnnual && (
            <div className="mt-8 flex justify-center gap-2">
              {([['monthly', 'شهري'], ['annual', 'سنوي']] as const).map(([k, label]) => (
                <Link
                  key={k}
                  href={`/?billing=${k}#pricing`}
                  scroll={false}
                  aria-current={annual === (k === 'annual') ? 'true' : undefined}
                  className={`min-h-11 rounded-xl border px-6 py-2.5 text-sm font-semibold ${
                    annual === (k === 'annual') ? 'border-ignite-500 bg-ignite-500 text-white' : 'border-gray-300 text-gray-800 hover:border-ignite-500'
                  }`}
                >
                  {t(label)}
                </Link>
              ))}
            </div>
          )}
          <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((p, i) => {
              const db = prices.get(p.name)
              const yearly = annual && db?.annual_published ? db : null
              const price = yearly ? num(annualPrice(yearly.monthly_price, yearly.annual_discount)) : db ? num(db.monthly_price) : p.price
              return (
              <div
                key={p.name}
                data-spot
                data-reveal
                style={{ ['--d' as string]: i }}
                className={`relative flex flex-col rounded-2xl border bg-white p-6 transition hover:-translate-y-1 ${
                  p.popular ? 'border-ignite-500 shadow-xl shadow-ignite-500/10 ring-1 ring-ignite-500' : 'border-gray-200'
                }`}
              >
                {p.popular && (
                  <span className="absolute -top-3 start-6 rounded-full bg-ignite-500 px-3 py-0.5 text-xs font-semibold text-white">
                    {t('الأكثر طلبًا')}
                  </span>
                )}
                <h3 className="text-lg font-bold">{t(p.name)}</h3>
                <p className="mt-1 text-sm text-gray-500">{t(p.desc)}</p>
                <div className="mt-5 min-h-12">
                  {p.price ? (
                    <>
                      {yearly && Number(yearly.annual_discount) > 0 && (
                        <p className="text-sm">
                          <s className="text-gray-400">{num(Number(yearly.monthly_price) * 12)}</s>{' '}
                          <span className="font-semibold text-green-700">{t('خصم')} {Number(yearly.annual_discount)}%</span>
                        </p>
                      )}
                      <span className="text-3xl font-extrabold tabular-nums">{price}</span>{' '}
                      <span className="text-sm text-gray-500">{t(yearly ? 'ج.م / سنويًا' : p.period)}</span>
                    </>
                  ) : (
                    <span className="text-2xl font-extrabold">{t('حسب الطلب')}</span>
                  )}
                </div>
                <ul className="mt-5 flex-1 space-y-2.5 text-sm text-gray-700">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                      {t(f)}
                    </li>
                  ))}
                </ul>
                <a
                  href={p.price ? startHref : '#demo'}
                  className={`mt-6 rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition ${
                    p.popular ? 'bg-ignite-500 text-white hover:bg-ignite-600' : 'border border-gray-300 text-gray-800 hover:border-ignite-500 hover:text-ignite-600'
                  }`}
                >
                  {t(p.price ? 'ابدأ التجربة' : 'كلمنا')}
                </a>
              </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* طلب عرض تجريبي */}
      <section id="demo" className="relative scroll-mt-20 overflow-hidden bg-[#08090b] py-24 text-white">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(40rem_28rem_at_85%_20%,rgba(238,27,49,.2),transparent)]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div data-reveal>
            <span className="text-sm font-semibold text-ignite-400">{t('عرض تجريبي')}</span>
            <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">{t('خلّينا نوريك السيستم على شغل معرضك')}</h2>
            <p className="mt-4 text-lg text-zinc-400">
              {t('سيب بياناتك وهنكلمك نحدد ميعاد، ونفرجك على السيستم بعربيات وأرقام شبه بتاعتك، ونرد على كل أسئلتك.')}
            </p>
            <ul className="mt-8 space-y-3 text-zinc-300">
              {['عرض لايف 30 دقيقة', 'نساعدك تنقل بياناتك القديمة', 'تدريب لفريقك بعد الاشتراك'].map((x) => (
                <li key={x} className="flex gap-3">
                  <Icon name="check" className="h-5 w-5 shrink-0 text-ignite-400" />
                  {t(x)}
                </li>
              ))}
            </ul>
            <div className="relative mt-10 hidden aspect-[16/10] max-w-md overflow-hidden rounded-3xl border border-white/10 lg:block">
              <Image src={PHOTOS.keys.src} alt={t(PHOTOS.keys.alt)} fill sizes="28rem" className="object-cover" />
            </div>
          </div>
          <div data-reveal className="rounded-3xl bg-white p-6 text-gray-900 shadow-2xl sm:p-8">
            {sp.demo === 'ok' ? (
              <div className="py-10 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-green-50 text-green-700">
                  <Icon name="check" className="h-7 w-7" />
                </span>
                <h3 className="mt-4 text-xl font-bold">{t('وصلنا طلبك')}</h3>
                <p className="mt-2 text-gray-600">{t('هنكلمك في أقرب وقت نحدد ميعاد العرض.')}</p>
              </div>
            ) : (
              <form action={requestDemo} className="grid gap-4 sm:grid-cols-2">
                {(sp.demo === 'missing' || sp.demo === 'error') && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">
                    {t(sp.demo === 'missing' ? 'اكتب اسمك ورقم تليفون صحيح' : 'حصلت مشكلة، جرّب تاني')}
                  </p>
                )}
                <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{t('الاسم')} *</span>
                  <input name="name" required minLength={2} maxLength={100} className={field} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{t('رقم الموبايل / واتساب')} *</span>
                  <input name="phone" required type="tel" dir="ltr" maxLength={30} className={field} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{t('اسم المعرض')}</span>
                  <input name="showroom_name" maxLength={120} className={field} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{t('المدينة')}</span>
                  <input name="city" maxLength={80} className={field} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{t('الإيميل')}</span>
                  <input name="email" type="email" dir="ltr" maxLength={200} className={field} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{t('عدد العربيات في المعرض')}</span>
                  <select name="cars_count" className={field} defaultValue="">
                    <option value="">—</option>
                    {['أقل من 20', '20 - 50', '50 - 150', 'أكتر من 150'].map((o) => (
                      <option key={o} value={o}>
                        {t(o)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium">{t('عايز تعرف إيه بالظبط؟')}</span>
                  <textarea name="message" rows={3} maxLength={2000} className={field} />
                </label>
                <div className="sm:col-span-2">
                  <SubmitButton className="w-full rounded-xl !bg-ignite-500 py-3 hover:!bg-ignite-600">{t('ابعت الطلب')}</SubmitButton>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* أسئلة شائعة */}
      <section id="faq" className="scroll-mt-20 py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <SectionHead kicker={t('أسئلة شائعة')} title={t('عندك سؤال؟')} />
          <div className="mt-10 space-y-3">
            {FAQ.map(([q, a], i) => (
              <details key={q} data-spot data-reveal style={{ ['--d' as string]: i % 3 }} className="group rounded-2xl border border-gray-200 bg-white px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {t(q)}
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gray-100 text-gray-500 transition group-open:rotate-45 group-open:bg-ignite-500 group-open:text-white">
                    +
                  </span>
                </summary>
                <p className="mt-3 leading-relaxed text-gray-600">{t(a)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* دعوة أخيرة */}
      <section className="px-4 pb-24 sm:px-6">
        <div data-reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-[#08090b] px-6 py-16 text-center text-white sm:px-12">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(30rem_16rem_at_50%_120%,rgba(238,27,49,.45),transparent)]" />
          <div aria-hidden className="lp-lanes absolute inset-x-0 bottom-6 h-[3px] opacity-30" />
          <div className="relative">
            <h2 className="text-3xl font-extrabold sm:text-4xl">{t('جاهز تنظم معرضك؟')}</h2>
            <p className="mx-auto mt-3 max-w-xl text-zinc-400">{t('ابدأ النهارده، ودخّل أول عربية في أقل من 5 دقايق.')}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link data-magnet href={startHref} className={btnPrimary}>
                {startLabel}
              </Link>
              <a data-magnet href="#demo" className="rounded-xl border border-white/25 px-6 py-3 font-semibold hover:bg-white/10">
                {t('اطلب عرض تجريبي')}
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-gray-500 sm:px-6">
          <Logo brand={brand} small />
          <nav className="flex flex-wrap gap-5">
            {NAV_LINKS.map(([href, label]) => (
              <a key={href} href={href} className="hover:text-gray-800">
                {t(label)}
              </a>
            ))}
            <Link href="/login" className="hover:text-gray-800">
              {t('تسجيل الدخول')}
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <div className="sm:hidden">
              <ThemeSwitch initial={theme} compact />
            </div>
            <LangSwitch className="sm:hidden" />
            <span>
              © {new Date().getFullYear()} {brand}
            </span>
          </div>
        </div>
        <p className="mx-auto mt-6 max-w-7xl px-4 text-[11px] text-gray-400 sm:px-6">
          {t('الصور')}: {[PHOTOS.hero, PHOTOS.showroom, PHOTOS.handover].map((p) => p.credit).filter((v, i, a) => a.indexOf(v) === i).join(' · ')}
        </p>
      </footer>
    </div>
  )
}

function Logo({ brand, small = false }: { brand: string; small?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2 font-extrabold ${small ? 'text-base text-gray-800' : 'text-lg'}`}>
      <LogoMark className={small ? 'h-7 w-7' : 'h-9 w-9'} />
      {brand}
    </Link>
  )
}

function SectionHead({ kicker, title, sub, align = 'center' }: { kicker: string; title: string; sub?: string; align?: 'center' | 'start' }) {
  return (
    <div data-reveal className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'}>
      <span className="text-sm font-semibold text-ignite-600">{kicker}</span>
      <h2 className="mt-2 text-3xl leading-tight font-extrabold sm:text-4xl">{title}</h2>
      {sub && <p className="mt-4 text-lg leading-relaxed text-gray-600">{sub}</p>}
    </div>
  )
}

/** شكل لوحة التحكم معمول بالكود، وبيميل مع الماوس */
function DashboardMock({ t }: { t: T }) {
  const bars = [38, 52, 44, 61, 57, 72, 84]
  const appts: [string, string, string, string][] = [
    ['10:00', 'تجربة قيادة', 'هيونداي توسان 2023', 'bg-purple-400/15 text-purple-200'],
    ['12:30', 'معاينة', 'كيا سبورتاج 2021', 'bg-cyan-400/15 text-cyan-100'],
    ['15:00', 'تسليم عربية', 'تويوتا كورولا 2024', 'bg-teal-400/15 text-teal-100'],
  ]
  const stock: [string, string, string][] = [
    ['Toyota Corolla 2024', 'متاحة', 'text-teal-300'],
    ['Hyundai Tucson 2023', 'محجوزة', 'text-yellow-300'],
    ['Kia Sportage 2021', 'أمانة', 'text-cyan-300'],
  ]
  return (
    <div data-tilt="7" className="relative rounded-3xl border border-white/10 bg-zinc-900/80 p-4 shadow-[0_40px_120px_-20px_rgba(238,27,49,.35)] sm:p-6">
      <div className="lp-glare" />
      <div className="mb-5 flex items-center justify-between">
        <div className="flex gap-1.5" dir="ltr">
          <span className="h-3 w-3 rounded-full bg-red-400/80" />
          <span className="h-3 w-3 rounded-full bg-yellow-400/80" />
          <span className="h-3 w-3 rounded-full bg-lime-400/80" />
        </div>
        <span className="text-xs text-zinc-500">{t('لوحة التحكم')}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" style={{ transform: 'translateZ(30px)' }}>
        {[
          ['عربيات في المخزون', '48', 'car'],
          ['مبيعات الشهر', '12', 'chart'],
          ['في الخزن', '2.6M', 'wallet'],
          ['ربح الشهر', '410K', 'ledger'],
        ].map(([l, v, ic]) => (
          <div key={l} className="rounded-2xl bg-white/[.05] p-4 transition hover:bg-white/[.09]">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              {t(l)}
              <Icon name={ic} className="h-4 w-4 text-ignite-400" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums" dir="ltr">
              {v}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3" style={{ transform: 'translateZ(20px)' }}>
        <div className="rounded-2xl bg-white/[.05] p-4">
          <div className="mb-3 text-sm font-semibold text-zinc-300">{t('مواعيد النهارده')}</div>
          <div className="space-y-2">
            {appts.map(([time, kind, car, cls]) => (
              <div key={time} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${cls}`}>
                <span dir="ltr" className="font-bold tabular-nums">
                  {time}
                </span>
                <span className="font-semibold">{t(kind)}</span>
                <span className="truncate opacity-80">{t(car)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-white/[.05] p-4">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="font-semibold text-zinc-300">{t('مبيعات الأسبوع')}</span>
            <span className="rounded-full bg-lime-400/15 px-2 py-0.5 text-xs font-semibold text-lime-300" dir="ltr">
              +18%
            </span>
          </div>
          <div className="flex h-28 items-end gap-1.5" dir="ltr">
            {bars.map((h, i) => (
              <span
                key={i}
                className={`flex-1 rounded-t transition-opacity hover:opacity-100 ${i === bars.length - 1 ? 'bg-ignite-500' : 'bg-ignite-500/35 hover:bg-ignite-500/70'}`}
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-white/[.05] p-4">
          <div className="mb-3 text-sm font-semibold text-zinc-300">{t('العربيات')}</div>
          <div className="space-y-2.5 text-xs">
            {stock.map(([car, st, cls]) => (
              <div key={car} className="flex items-center justify-between gap-2">
                <span dir="ltr" className="truncate text-zinc-200">
                  {car}
                </span>
                <span className={`font-semibold ${cls}`}>{t(st)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-2xl border border-yellow-300/20 bg-yellow-300/10 px-4 py-2.5 text-xs text-yellow-100">
        <span>{t('3 مقبوضات مستنية تأكيد دخول الخزنة')}</span>
        <span className="font-semibold">{t('راجع')} ←</span>
      </div>
    </div>
  )
}
