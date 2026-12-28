'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useT } from './i18n-client'
import { PHOTO_TYPES, uploadCarPhotos } from '@/lib/car-photos'

/** زرار رفع صور على كارت العربية من غير ما تفتح صفحتها */
export function PhotoUploadButton({ tenantId, carId, label, className = '' }: { tenantId: string; carId: string; label: string; className?: string }) {
  const t = useT()
  const router = useRouter()
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(0)
  const [, start] = useTransition()
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={PHOTO_TYPES}
        multiple
        hidden
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (!files.length) return
          setBusy(true)
          setFailed(await uploadCarPhotos(tenantId, carId, files).catch(() => files.length))
          setBusy(false)
          start(() => router.refresh())
        }}
      />
      <button type="button" disabled={busy} onClick={() => ref.current?.click()} className={`rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-60 ${className}`}>
        {busy ? t('جاري الرفع…') : label}
      </button>
      {failed > 0 && <p role="alert" className="mt-1 text-xs text-red-700">{t('فيه صور ما اترفعتش، جرّبها تاني')} ({failed})</p>}
    </>
  )
}
