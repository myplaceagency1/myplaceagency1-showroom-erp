'use client'

import { useEffect, useState } from 'react'
import { useLang, useT } from './i18n-client'
import { NavIcon } from './nav-icon'
import { openLesson, readDone } from './trainer'
import { LESSON_GROUPS } from '@/lib/training'

type Item = { id: string; group: string; title: string; steps: number }

export function TrainingList({ lessons }: { lessons: Item[] }) {
  const t = useT()
  const lang = useLang()
  const [done, setDone] = useState<string[]>([])
  useEffect(() => {
    const load = () => setDone(readDone())
    load()
    window.addEventListener('trainer:done', load)
    return () => window.removeEventListener('trainer:done', load)
  }, [])
  const n = lessons.filter((l) => done.includes(l.id)).length
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <div className="mb-2 flex justify-between text-sm font-semibold">
          <span>{t('خلصت')}</span>
          <span className="tabular-nums">
            {n} / {lessons.length}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full bg-brand-600" style={{ width: `${lessons.length ? (n / lessons.length) * 100 : 0}%` }} />
        </div>
      </div>
      {Object.entries(LESSON_GROUPS).map(([g, name]) => {
        const items = lessons.filter((l) => l.group === g)
        if (!items.length) return null
        return (
          <section key={g}>
            <h2 className="mb-2 font-bold">{name[lang === 'ar' ? 0 : 1]}</h2>
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
              {items.map((l) => (
                <li key={l.id}>
                  <button onClick={() => openLesson(l.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start hover:bg-gray-50">
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${done.includes(l.id) ? 'border-green-700 text-green-700' : 'border-gray-300 text-transparent'}`}>
                      <NavIcon name="check" className="h-4 w-4" />
                    </span>
                    <span className="flex-1 text-sm font-medium">{l.title}</span>
                    <span className="shrink-0 text-xs text-gray-500">
                      {l.steps} {t('خطوات')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
