'use client'

import { useEffect, useRef, useState } from 'react'
import { useT } from './i18n-client'
import { PHOTO_TYPES, uploadCarPhotos } from '@/lib/car-photos'

type Result = { path: string; id?: string }

/** فورم عربية جديدة: العربية بتتسجل الأول وبعدها صورها بتترفع، وبعدين نفتح صفحتها */
export function NewCarForm({ tenantId, action, canUpload, children, submit }: { tenantId: string; action: (fd: FormData) => Promise<Result>; canUpload: boolean; children: React.ReactNode; submit: React.ReactNode }) {
  const t = useT()
  const ref = useRef<HTMLInputElement>(null)
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([])
  const live = useRef(photos)
  live.current = photos
  useEffect(() => () => live.current.forEach((p) => URL.revokeObjectURL(p.url)), [])

  async function run(fd: FormData) {
    const res = await action(fd)
    let path = res.path
    if (res.id && photos.length) {
      const failed = await uploadCarPhotos(tenantId, res.id, photos.map((p) => p.file)).catch(() => photos.length)
      if (failed) path = `/cars/${res.id}?error=${encodeURIComponent('العربية اتسجلت، لكن فيه صور ما اترفعتش. ارفعها من صفحة العربية')}`
    }
    // تحميل كامل: التنقل من جوه الـ action كان بيضيع أحيانًا والزرار يرجع كأن مفيش حاجة حصلت
    window.location.assign(path)
    await new Promise(() => {})
  }

  return (
    <form action={run} className="max-w-4xl space-y-6">
      {children}
      {canUpload && (
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">{t('صور العربية')}</h2>
              <p className="text-sm text-gray-500">{t('أول صورة هي الغلاف. الصور بتترفع لما تحفظ العربية.')}</p>
            </div>
            <input
              ref={ref}
              type="file"
              accept={PHOTO_TYPES}
              multiple
              hidden
              onChange={(e) => {
                const add = Array.from(e.target.files ?? []).map((file) => ({ file, url: URL.createObjectURL(file) }))
                e.target.value = ''
                setPhotos((old) => [...old, ...add])
              }}
            />
            <button type="button" onClick={() => ref.current?.click()} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-gray-50">{t('+ اختار صور')}</button>
          </div>
          {photos.length > 0 && (
            <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
              {photos.map((p, i) => (
                <li key={p.url} className="overflow-hidden rounded-xl border border-gray-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.file.name} className="aspect-[4/3] w-full object-cover" />
                  <div className="flex justify-between px-2 py-1.5 text-xs">
                    <span className="font-semibold">{i === 0 ? t('الغلاف') : ''}</span>
                    <button type="button" className="text-red-700" onClick={() => { URL.revokeObjectURL(p.url); setPhotos((old) => old.filter((x) => x !== p)) }}>{t('مسح')}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {submit}
    </form>
  )
}
