import type { Metadata } from 'next'
import Link from 'next/link'
import { getLang, getT } from '@/lib/i18n'
import { getTheme } from '@/lib/theme'
import { createClient } from '@/lib/supabase/server'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { SubmitButton } from '@/components/submit'
import { Icon } from '@/components/landing/icon'
import { requestDemo } from '@/components/landing/actions'
import { AUDIENCE, BRAND, DAY, FAQ, FEATURES, FLOW, NAV_LINKS, PLANS, ROLES, SECURITY, STATS, STEPS } from '@/components/landing/data'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  const lang = await getLang()
  return {
    title: `${BRAND[lang]} — ${t('سيستم إدارة معارض العربيات')}`,
    description: t('المخزون والحسابات والعملاء والمواعيد والمرتبات لمعرض العربيات في سيستم واحد، بالعربي والإنجليزي.'),
  }
}

const field =
  'w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100'

export default async function Landing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const t = await getT()
  const lang = await getLang()
  const theme = await getTheme()
  const sp = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const brand = BRAND[lang]

  return (
    <div className="min-h-screen bg-white">
      {/* الشريط العلوي */}
      <header className="sticky top-0 z-30 border-b border-gray-200/70 bg-[var(--surface)]/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-lg font-extrabold">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white">
              <Icon name="car" className="h-5 w-5" />
            </span>
            {brand}
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-gray-600 md:flex">
            {NAV_LINKS.map(([href, label]) => (
              <a key={href} href={href} className="hover:text-brand-700">
                {t(label)}
              </a>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <ThemeSwitch initial={theme} compact />
            </div>
            <LangSwitch className="hidden sm:block" />
            {user ? (
              <Link href="/dashboard" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                {t('ادخل على السيستم')}
              </Link>
            ) : (
              <>
                <Link href="/login" className="hidden rounded-xl px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 sm:block">
                  {t('تسجيل الدخول')}
                </Link>
                <Link href="/signup" className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                  {t('جرّب مجانًا')}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* الواجهة الرئيسية */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              'radial-gradient(60rem 30rem at 85% -10%, rgba(31,95,209,.55), transparent 60%), radial-gradient(40rem 25rem at 0% 110%, rgba(16,185,129,.22), transparent 60%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[.07]"
          style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '44px 44px' }}
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-slate-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t('معمول مخصوص لمعارض العربيات')}
            </span>
            <h1 className="mt-5 text-4xl leading-tight font-extrabold sm:text-5xl lg:leading-[1.2]">
              {t('معرضك كله في سيستم واحد')}
              <span className="block bg-gradient-to-l from-cyan-300 to-teal-300 bg-clip-text text-transparent rtl:bg-gradient-to-r">
                {t('من دخول العربية لحد آخر جنيه')}
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">
              {t('المخزون والحسابات والعملاء والمواعيد والمرتبات والعمولات، بصلاحيات لكل موظف، وموافقة على كل جنيه بيدخل أو يخرج من الخزنة.')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={user ? '/dashboard' : '/signup'}
                className="inline-flex items-center gap-2 rounded-xl bg-[#fff] px-6 py-3 font-semibold text-slate-900 shadow-lg shadow-brand-600/20 hover:bg-slate-100"
              >
                {t(user ? 'ادخل على السيستم' : 'ابدأ تجربتك المجانية')}
                <Icon name="arrow" className="h-4 w-4 rtl:rotate-180" />
              </Link>
              <a href="#demo" className="rounded-xl border border-white/25 px-6 py-3 font-semibold text-white hover:bg-white/10">
                {t('اطلب عرض تجريبي')}
              </a>
            </div>
            <p className="mt-4 text-sm text-slate-400">{t('من غير كارت · تقدر تلغي في أي وقت · عربي وإنجليزي')}</p>
          </div>
          <DashboardMock t={t} />
        </div>
      </section>

      {/* معمول لمين */}
      <section className="border-b border-gray-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3 px-4 py-6 text-sm text-gray-600 sm:px-6">
          <span className="font-semibold text-gray-800">{t('مناسب لـ')}</span>
          {AUDIENCE.map((a) => (
            <span key={a} className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1">
              {t(a)}
            </span>
          ))}
        </div>
      </section>

      {/* المميزات */}
      <section id="features" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead
            kicker={t('المميزات')}
            title={t('كل اللي المعرض محتاجه، من غير شيتات ولا دفاتر')}
            sub={t('كل قسم مربوط بالتاني: البيعة بتعمل القيد، والعربون بيقفل العربية، والعمولة بتتحسب من الربح لوحدها.')}
          />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="group rounded-2xl border border-gray-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-brand-600/40 hover:shadow-lg hover:shadow-brand-600/5">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon name={f.icon} />
                </span>
                <h3 className="mt-4 text-lg font-bold">{t(f.title)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{t(f.body)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* رحلة العربية */}
      <section className="bg-gray-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead kicker={t('دورة الشغل')} title={t('من أول ما العربية تدخل لحد ما فلوسها تتحصل')} />
          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {FLOW.map(([title, body], i) => (
              <li key={title} className="relative rounded-2xl border border-gray-200 bg-white p-5">
                <span className="text-xs font-bold text-brand-700 tabular-nums">0{i + 1}</span>
                <h3 className="mt-2 font-bold">{t(title)}</h3>
                <p className="mt-1 text-sm text-gray-600">{t(body)}</p>
                {i < FLOW.length - 1 && (
                  <Icon name="arrow" className="absolute top-1/2 -end-3.5 z-10 hidden h-5 w-5 -translate-y-1/2 text-gray-400 lg:block rtl:rotate-180" />
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* الصلاحيات والأمان */}
      <section className="py-20">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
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
          <div className="rounded-3xl border border-gray-200 bg-gray-50 p-6 sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white">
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
                  className={`rounded-full border px-3 py-1.5 text-sm ${i === 0 ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-gray-200 bg-white text-gray-700'}`}
                >
                  {t(r)}
                </span>
              ))}
            </div>
            <div className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white text-sm">
              {[
                ['البائع', ['عرض', 'إضافة'], ['ترحيل', 'مسح']],
                ['المحاسب', ['عرض', 'إضافة', 'ترحيل'], ['مسح']],
                ['المدير العام', ['عرض', 'إضافة', 'تعديل', 'ترحيل'], []],
              ].map(([role, yes, no]) => (
                <div key={role as string} className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 last:border-0">
                  <span className="w-28 font-semibold">{t(role as string)}</span>
                  {(yes as string[]).map((a) => (
                    <span key={a} className="rounded-md bg-green-50 px-2 py-0.5 text-xs text-green-700">
                      ✓ {t(a)}
                    </span>
                  ))}
                  {(no as string[]).map((a) => (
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

      {/* أرقام */}
      <section className="bg-brand-600 text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-12 text-center sm:px-6 lg:grid-cols-4">
          {STATS.map(([n, l]) => (
            <div key={l}>
              <div className="text-4xl font-extrabold tabular-nums">{n}</div>
              <div className="mt-1 text-sm text-white/80">{t(l)}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ابدأ في ٣ خطوات */}
      <section id="how" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead kicker={t('إزاي تبدأ')} title={t('شغّال في نفس اليوم، في 3 خطوات')} />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map(([title, body], i) => (
              <div key={title} className="rounded-2xl border border-gray-200 bg-white p-7">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-600 font-bold text-white tabular-nums">{i + 1}</span>
                <h3 className="mt-4 text-lg font-bold">{t(title)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{t(body)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* يوم في معرضك */}
      <section className="bg-gray-50 py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <SectionHead kicker={t('يوم في معرضك')} title={t('كل واحد عارف دوره، وكل جنيه متسجل')} />
          <ol className="relative mt-12 space-y-6 border-s-2 border-gray-200 ps-8">
            {DAY.map(([time, who, what]) => (
              <li key={time} className="relative">
                <span className="absolute -start-[2.6rem] top-1.5 h-4 w-4 rounded-full border-4 border-gray-50 bg-brand-600" />
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span dir="ltr" className="font-bold text-brand-700 tabular-nums">
                    {time}
                  </span>
                  <span className="text-sm font-semibold text-gray-800">{t(who)}</span>
                </div>
                <p className="mt-1 text-gray-600">{t(what)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* الأسعار */}
      <section id="pricing" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHead kicker={t('الأسعار')} title={t('باقات على قد معرضك')} sub={t('كل الباقات فيها فترة تجريبية مجانية، والأسعار شاملة التحديثات.')} />
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((p) => (
              <div
                key={p.name}
                className={`relative flex flex-col rounded-2xl border bg-white p-6 ${p.popular ? 'border-brand-600 shadow-xl shadow-brand-600/10 ring-1 ring-brand-600' : 'border-gray-200'}`}
              >
                {p.popular && (
                  <span className="absolute -top-3 start-6 rounded-full bg-brand-600 px-3 py-0.5 text-xs font-semibold text-white">
                    {t('الأكثر طلبًا')}
                  </span>
                )}
                <h3 className="text-lg font-bold">{t(p.name)}</h3>
                <p className="mt-1 text-sm text-gray-500">{t(p.desc)}</p>
                <div className="mt-5 min-h-12">
                  {p.price ? (
                    <>
                      <span className="text-3xl font-extrabold tabular-nums">{p.price}</span>{' '}
                      <span className="text-sm text-gray-500">{t(p.period)}</span>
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
                  href={p.price ? '/signup' : '#demo'}
                  className={`mt-6 rounded-xl px-4 py-2.5 text-center text-sm font-semibold ${
                    p.popular ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-gray-300 text-gray-800 hover:bg-gray-50'
                  }`}
                >
                  {t(p.price ? 'ابدأ التجربة' : 'كلمنا')}
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* طلب عرض تجريبي */}
      <section id="demo" className="scroll-mt-20 bg-slate-950 py-20 text-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <span className="text-sm font-semibold text-cyan-300">{t('عرض تجريبي')}</span>
            <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">{t('خلّينا نوريك السيستم على شغل معرضك')}</h2>
            <p className="mt-4 text-lg text-slate-300">
              {t('سيب بياناتك وهنكلمك نحدد ميعاد، ونفرجك على السيستم بعربيات وأرقام شبه بتاعتك، ونرد على كل أسئلتك.')}
            </p>
            <ul className="mt-8 space-y-3 text-slate-300">
              {['عرض لايف 30 دقيقة', 'نساعدك تنقل بياناتك القديمة', 'تدريب لفريقك بعد الاشتراك'].map((x) => (
                <li key={x} className="flex gap-3">
                  <Icon name="check" className="h-5 w-5 shrink-0 text-emerald-400" />
                  {t(x)}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl bg-white p-6 text-gray-900 shadow-2xl sm:p-8">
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
                  <SubmitButton className="w-full rounded-xl py-3">{t('ابعت الطلب')}</SubmitButton>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* أسئلة شائعة */}
      <section id="faq" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <SectionHead kicker={t('أسئلة شائعة')} title={t('عندك سؤال؟')} />
          <div className="mt-10 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {t(q)}
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gray-100 text-gray-500 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 leading-relaxed text-gray-600">{t(a)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* دعوة أخيرة */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="mx-auto max-w-5xl rounded-3xl bg-gradient-to-br from-brand-600 to-indigo-900 px-6 py-14 text-center text-white sm:px-12">
          <h2 className="text-3xl font-extrabold sm:text-4xl">{t('جاهز تنظم معرضك؟')}</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/80">{t('ابدأ النهارده، ودخّل أول عربية في أقل من 5 دقايق.')}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={user ? '/dashboard' : '/signup'} className="rounded-xl bg-[#fff] px-6 py-3 font-semibold text-slate-900 hover:bg-slate-100">
              {t(user ? 'ادخل على السيستم' : 'ابدأ تجربتك المجانية')}
            </Link>
            <a href="#demo" className="rounded-xl border border-white/40 px-6 py-3 font-semibold hover:bg-white/10">
              {t('اطلب عرض تجريبي')}
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-gray-500 sm:px-6">
          <div className="flex items-center gap-2 font-bold text-gray-800">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-600 text-white">
              <Icon name="car" className="h-4 w-4" />
            </span>
            {brand}
          </div>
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
      </footer>
    </div>
  )
}

function SectionHead({ kicker, title, sub, align = 'center' }: { kicker: string; title: string; sub?: string; align?: 'center' | 'start' }) {
  return (
    <div className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'}>
      <span className="text-sm font-semibold text-brand-700">{kicker}</span>
      <h2 className="mt-2 text-3xl font-extrabold sm:text-4xl">{title}</h2>
      {sub && <p className="mt-4 text-lg leading-relaxed text-gray-600">{sub}</p>}
    </div>
  )
}

/** شكل لوحة التحكم معمول بالكود (مش صورة) عشان يبان حاد ويتقلب مع اللغة */
function DashboardMock({ t }: { t: (s: string) => string }) {
  const bars = [38, 52, 44, 61, 57, 72, 84]
  const appts: [string, string, string, string][] = [
    ['10:00', 'تجربة قيادة', 'هيونداي توسان 2023', 'bg-purple-400/20 text-purple-200'],
    ['12:30', 'معاينة', 'كيا سبورتاج 2021', 'bg-cyan-400/20 text-cyan-100'],
    ['15:00', 'تسليم عربية', 'تويوتا كورولا 2024', 'bg-teal-400/20 text-teal-100'],
  ]
  return (
    <div className="relative">
      <div className="absolute -inset-4 rounded-[2rem] bg-brand-600/20 blur-2xl" aria-hidden />
      <div className="relative rounded-2xl border border-white/10 bg-slate-900/90 p-4 shadow-2xl backdrop-blur sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex gap-1.5" dir="ltr">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <span className="text-xs text-slate-400">{t('لوحة التحكم')}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['عربيات في المخزون', '48'],
            ['مبيعات الشهر', '12'],
            ['في الخزن', '2.6M'],
            ['ربح الشهر', '410K'],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl bg-white/5 p-3">
              <div className="text-[11px] text-slate-400">{t(l)}</div>
              <div className="mt-1 text-xl font-bold tabular-nums" dir="ltr">
                {v}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1.2fr_1fr]">
          <div className="rounded-xl bg-white/5 p-3">
            <div className="mb-2 text-xs font-semibold text-slate-300">{t('مواعيد النهارده')}</div>
            <div className="space-y-2">
              {appts.map(([time, kind, car, cls]) => (
                <div key={time} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${cls}`}>
                  <span dir="ltr" className="font-bold tabular-nums">
                    {time}
                  </span>
                  <span className="font-semibold">{t(kind)}</span>
                  <span className="truncate opacity-80">{t(car)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300">{t('مبيعات الأسبوع')}</span>
              <span className="rounded-full bg-teal-400/15 px-2 py-0.5 font-semibold text-teal-300" dir="ltr">
                +18%
              </span>
            </div>
            <div className="flex h-24 items-end gap-1.5" dir="ltr">
              {bars.map((h, i) => (
                <span
                  key={i}
                  className={`flex-1 rounded-t ${i === bars.length - 1 ? 'bg-cyan-400' : 'bg-cyan-400/35'}`}
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between rounded-xl border border-yellow-300/20 bg-yellow-300/10 px-3 py-2 text-xs text-yellow-100">
          <span>{t('3 مقبوضات مستنية تأكيد دخول الخزنة')}</span>
          <span className="font-semibold">{t('راجع')}</span>
        </div>
      </div>
    </div>
  )
}
