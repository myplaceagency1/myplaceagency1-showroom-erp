'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useLang, useT } from './i18n-client'
import { NavIcon } from './nav-icon'
import { LESSONS, findLessons, labelsIn, pieces, type Lesson, type Text } from '@/lib/training'

const DONE = 'training-done'
export const readDone = (): string[] => {
  try {
    const x = JSON.parse(localStorage.getItem(DONE) ?? '[]')
    return Array.isArray(x) ? x : []
  } catch {
    return []
  }
}
export const openLesson = (id: string) => window.dispatchEvent(new CustomEvent('trainer:open', { detail: id }))

type Chat = { q: string; ids: string[] }

/** بيدوّر على الزرار أو الخانة بالاسم في الصفحة المفتوحة، ويشاور عليها */
function pointTo(label: string): boolean {
  const same = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  const all = [...document.querySelectorAll<HTMLElement>('main button, main a, main summary, main label > span, main legend, main h1, main h2, main h3, main th, main label, main p, main span, header a')].filter(
    (el) => el.getClientRects().length && !el.closest('[data-trainer]'),
  )
  const el = all.find((x) => same(x) === label) ?? all.find((x) => same(x).startsWith(label) && same(x).length < label.length + 25)
  if (!el) return false
  const target = el.closest<HTMLElement>('button, a, label') ?? el
  target.scrollIntoView({ behavior: 'smooth', block: 'center' })
  target.classList.add('trainer-point')
  setTimeout(() => target.classList.remove('trainer-point'), 4000)
  return true
}

/** المدرّب: بيشرح السيستم من دليل مبني جواه، من غير ذكاء اصطناعي خارجي ولا تكلفة */
export function Trainer({ allowed, raised }: { allowed: string[]; raised?: boolean }) {
  const t = useT()
  const lang = useLang()
  const path = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [chat, setChat] = useState<Chat[]>([])
  const [active, setActive] = useState<{ id: string; step: number } | null>(null)
  const [missing, setMissing] = useState('')
  const end = useRef<HTMLDivElement>(null)

  const can = (l: Lesson) => allowed.includes(l.id)
  const say = (x: Text) => x[lang === 'ar' ? 0 : 1]
  const lesson = active && LESSONS.find((l) => l.id === active.id)
  const here = LESSONS.filter((l) => can(l) && l.href.split('?')[0] === path)
  const suggestions = here.length ? here : LESSONS.filter(can).filter((l) => l.group !== 'start').slice(0, 5)

  const start = (id: string) => {
    setActive({ id, step: 0 })
    setMissing('')
    setOpen(true)
  }
  useEffect(() => {
    const on = (e: Event) => start((e as CustomEvent<string>).detail)
    window.addEventListener('trainer:open', on)
    return () => window.removeEventListener('trainer:open', on)
  }, [])
  useEffect(() => {
    setMissing('')
  }, [path, active])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [chat])

  const ask = (q: string) => {
    if (!q.trim()) return
    setChat((c) => [...c, { q: q.trim(), ids: findLessons(q).map((l) => l.id) }].slice(-10))
    setInput('')
  }
  const finish = () => {
    if (!lesson) return
    try {
      localStorage.setItem(DONE, JSON.stringify([...new Set([...readDone(), lesson.id])]))
    } catch {}
    window.dispatchEvent(new Event('trainer:done'))
    setActive(null)
  }

  const rich = (x: Text) =>
    pieces(x, lang).map((p, i) =>
      p.label ? (
        <b key={i} className="font-bold text-brand-700">
          {p.text}
        </b>
      ) : (
        <span key={i}>{p.text}</span>
      ),
    )
  const pick = (l: Lesson) =>
    can(l) ? (
      <button key={l.id} onClick={() => start(l.id)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-start font-medium hover:border-brand-600">
        {say(l.title)}
        <span className="shrink-0 text-xs font-semibold text-brand-700">{t('ابدأ الدرس')}</span>
      </button>
    ) : (
      <div key={l.id} className="rounded-xl border border-gray-200 px-3 py-2 text-gray-500">
        {say(l.title)}
        <span className="block text-xs">{t('الخطوة دي محتاجة صلاحية مش عندك. كلّم مدير المعرض.')}</span>
      </div>
    )

  if (!open)
    return (
      <button
        data-trainer
        onClick={() => setOpen(true)}
        className={`fixed end-4 z-40 flex min-h-11 items-center gap-2 rounded-full bg-brand-600 px-4 py-3 text-sm font-semibold text-white shadow-lg lg:end-5 print:hidden ${raised ? 'bottom-36 lg:bottom-20' : 'bottom-20 lg:bottom-5'}`}
      >
        <NavIcon name="book" className="h-5 w-5" />
        <span className="sr-only sm:not-sr-only">{t('المدرّب')}</span>
      </button>
    )

  const step = lesson ? lesson.steps[active!.step] : null
  const last = lesson ? active!.step === lesson.steps.length - 1 : false
  const labels = step ? labelsIn(step[0]).map((x) => t(x)) : []
  const point = () => {
    const found = labels.find((x) => pointTo(x))
    setMissing(found ? '' : t('مش لاقيها في الصفحة دي. افتح صفحة الدرس، أو ادخل على العربية أو العميل الأول.'))
  }

  return (
    <div
      data-trainer
      role="dialog"
      aria-label={t('المدرّب')}
      className="fixed inset-x-3 bottom-20 z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-sm shadow-2xl sm:inset-x-auto sm:end-5 sm:w-[24rem] lg:bottom-5 print:hidden"
    >
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-2">
        <div className="min-w-0 truncate font-bold">{lesson ? say(lesson.title) : t('المدرّب')}</div>
        <div className="flex shrink-0">
          {lesson && (
            <button onClick={() => setActive(null)} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-gray-600 hover:bg-gray-100">
              {t('كل الدروس')}
            </button>
          )}
          <button onClick={() => setOpen(false)} aria-label={t('إغلاق')} className="grid h-10 w-10 place-items-center rounded-lg hover:bg-gray-100">
            <NavIcon name="close" className="h-4 w-4" />
          </button>
        </div>
      </div>

      {lesson && step ? (
        <div className="overflow-y-auto p-4">
          <div className="text-xs font-semibold text-gray-500">
            {t('خطوة')} {active!.step + 1} / {lesson.steps.length}
          </div>
          <p className="mt-1 text-base leading-relaxed">{rich(step)}</p>
          {last && lesson.tip && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-amber-900">{rich(lesson.tip)}</p>}
          {missing && <p className="mt-3 text-red-700" role="status">{missing}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {path !== lesson.href.split('?')[0] && (
              <button onClick={() => router.push(lesson.href)} className="min-h-10 rounded-lg border border-gray-300 px-3 font-semibold">
                {t('افتح صفحة الدرس')}
              </button>
            )}
            {labels.length > 0 && (
              <button onClick={point} className="min-h-10 rounded-lg border border-gray-300 px-3 font-semibold">
                {t('شاور لي عليها')}
              </button>
            )}
          </div>
          <div className="mt-3 flex justify-between gap-2 border-t border-gray-100 pt-3">
            <button
              disabled={active!.step === 0}
              onClick={() => setActive({ id: lesson.id, step: active!.step - 1 })}
              className="min-h-10 rounded-lg px-3 font-semibold text-gray-600 disabled:opacity-40"
            >
              {t('السابق')}
            </button>
            <button onClick={() => (last ? finish() : setActive({ id: lesson.id, step: active!.step + 1 }))} className="min-h-10 rounded-lg bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700">
              {last ? t('خلصت الدرس') : t('التالي')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {!chat.length && (
              <>
                <p className="text-gray-600">{t('اسألني تعمل أي حاجة في السيستم إزاي، وهمشي معاك خطوة خطوة.')}</p>
                <div className="space-y-2">{suggestions.map(pick)}</div>
              </>
            )}
            {chat.map((c, i) => (
              <div key={i} className="space-y-2">
                <div className="ms-auto w-fit max-w-[90%] rounded-2xl bg-brand-600 px-3.5 py-2 text-white">{c.q}</div>
                {c.ids.length ? (
                  c.ids.map((id) => pick(LESSONS.find((l) => l.id === id)!))
                ) : (
                  <p className="text-gray-600">{t('مش عندي درس قريب من سؤالك. جرّب كلمة تانية، زي: بيع، عربون، قسط، شيك، مرتب.')}</p>
                )}
              </div>
            ))}
            <div ref={end} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              ask(input)
            }}
            className="flex gap-2 border-t border-gray-100 p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              aria-label={t('اكتب سؤالك…')}
              placeholder={t('اكتب سؤالك…')}
              className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-base outline-none focus:border-brand-600 sm:text-sm"
            />
            <button disabled={!input.trim()} className="rounded-xl bg-brand-600 px-4 font-semibold text-white disabled:opacity-50">
              {t('إرسال')}
            </button>
          </form>
        </>
      )}
    </div>
  )
}
