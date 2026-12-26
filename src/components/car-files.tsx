'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useT } from './i18n-client'
import { fileKinds } from '@/lib/paperwork'

export type CarFile = { id: string; kind: string; file_name: string | null; storage_path: string; is_cover: boolean; url: string | null }

/** تصغير الصورة قبل الرفع (أسرع على الموبايل)؛ الأوراق بتترفع زي ما هي */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/jpeg', 0.85))
}

export function CarFiles({ tenantId, carId, files, canEdit, canDelete }: { tenantId: string; carId: string; files: CarFile[]; canEdit: boolean; canDelete: boolean }) {
  const t = useT()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [kind, setKind] = useState<string>('license')
  const [, start] = useTransition()
  const photoRef = useRef<HTMLInputElement>(null)
  const docRef = useRef<HTMLInputElement>(null)
  const photos = files.filter((f) => f.kind === 'photo')
  const docs = files.filter((f) => f.kind !== 'photo')
  const refresh = () => start(() => router.refresh())

  async function upload(list: FileList | null, as: string) {
    if (!list?.length) return
    setBusy(true)
    setError('')
    const sb = createClient()
    let hasCover = photos.some((f) => f.is_cover)
    for (const file of Array.from(list)) {
      try {
        const isPhoto = as === 'photo'
        const body: Blob = isPhoto ? await shrink(file) : file
        const ext = isPhoto ? 'jpg' : file.type === 'application/pdf' ? 'pdf' : (file.type.split('/')[1] ?? 'bin')
        const path = `${tenantId}/${carId}/${isPhoto ? 'photo' : 'doc'}/${crypto.randomUUID()}.${ext}`
        const up = await sb.storage.from('car-files').upload(path, body, { contentType: isPhoto ? 'image/jpeg' : file.type })
        if (up.error) throw up.error
        const cover = isPhoto && !hasCover
        const row = await sb.from('car_files').insert({ tenant_id: tenantId, car_id: carId, kind: as, storage_path: path, file_name: file.name.slice(0, 200), is_cover: cover })
        if (row.error) {
          await sb.storage.from('car-files').remove([path])
          throw row.error
        }
        if (cover) hasCover = true
      } catch {
        setError(t('الملف ما اترفعش. المسموح صور أو PDF لحد 10 ميجا.'))
      }
    }
    setBusy(false)
    if (photoRef.current) photoRef.current.value = ''
    if (docRef.current) docRef.current.value = ''
    refresh()
  }

  async function makeCover(id: string) {
    const sb = createClient()
    await sb.from('car_files').update({ is_cover: false }).eq('car_id', carId).eq('is_cover', true)
    const { error: e } = await sb.from('car_files').update({ is_cover: true }).eq('id', id)
    if (e) setError(t('الغلاف ما اتغيرش'))
    refresh()
  }

  async function remove(f: CarFile) {
    if (!window.confirm(t('تمسح الملف ده نهائي؟'))) return
    const sb = createClient()
    const { error: e, count } = await sb.from('car_files').delete({ count: 'exact' }).eq('id', f.id)
    if (e || !count) return setError(t('الملف ما اتمسحش'))
    await sb.storage.from('car-files').remove([f.storage_path])
    refresh()
  }

  const btn = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-60'

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{t('الصور')}</h3>
          {canEdit && (
            <>
              <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files, 'photo')} />
              <button type="button" className={btn} disabled={busy} onClick={() => photoRef.current?.click()}>
                {busy ? t('جاري الرفع…') : t('+ رفع صور')}
              </button>
            </>
          )}
        </div>
        {photos.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((f) => (
              <li key={f.id} className="overflow-hidden rounded-xl border border-gray-200">
                <a href={f.url ?? '#'} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url ?? ''} alt={f.file_name ?? ''} className="aspect-[4/3] w-full object-cover" />
                </a>
                <div className="flex justify-between gap-2 px-2 py-1.5 text-xs">
                  {f.is_cover ? <span className="font-semibold">{t('الغلاف')}</span> : canEdit ? <button type="button" className="text-brand-700" onClick={() => makeCover(f.id)}>{t('خليها الغلاف')}</button> : <span />}
                  {canDelete && <button type="button" className="text-red-700" onClick={() => remove(f)}>{t('مسح')}</button>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-500">{t('لسه مفيش صور.')}</p>
        )}
      </div>
      {canEdit && (
        <div className="border-t border-gray-100 pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{t('الأوراق')}</h3>
            <div className="flex gap-2">
              <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label={t('نوع الورقة')} className="rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm">
                {Object.entries(fileKinds).map(([k, l]) => (
                  <option key={k} value={k}>{t(l)}</option>
                ))}
              </select>
              <input ref={docRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" hidden onChange={(e) => upload(e.target.files, kind)} />
              <button type="button" className={btn} disabled={busy} onClick={() => docRef.current?.click()}>{t('+ رفع ورقة')}</button>
            </div>
          </div>
          {docs.length ? (
            <ul className="divide-y divide-gray-100 text-sm">
              {docs.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 py-2">
                  <a href={f.url ?? '#'} target="_blank" rel="noreferrer" className="min-w-0 truncate text-brand-700">
                    {t(fileKinds[f.kind as keyof typeof fileKinds] ?? f.kind)} — {f.file_name}
                  </a>
                  {canDelete && <button type="button" className="text-xs text-red-700" onClick={() => remove(f)}>{t('مسح')}</button>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">{t('لسه مفيش أوراق.')}</p>
          )}
        </div>
      )}
    </div>
  )
}
