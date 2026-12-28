import { createClient } from '@/lib/supabase/client'

export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp'

/** تصغير الصورة قبل الرفع (أسرع على الموبايل) */
export async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/jpeg', 0.85))
}

/** بيرفع صور العربية، وأول صورة بتبقى الغلاف لو مفيش غلاف. بيرجّع عدد اللي ما اترفعش. */
export async function uploadCarPhotos(tenantId: string, carId: string, files: File[]): Promise<number> {
  const sb = createClient()
  const { count } = await sb.from('car_files').select('id', { count: 'exact', head: true }).eq('car_id', carId).eq('is_cover', true)
  let hasCover = Boolean(count)
  let failed = 0
  for (const file of files) {
    try {
      const path = `${tenantId}/${carId}/photo/${crypto.randomUUID()}.jpg`
      const up = await sb.storage.from('car-files').upload(path, await shrink(file), { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const row = await sb.from('car_files').insert({ tenant_id: tenantId, car_id: carId, kind: 'photo', storage_path: path, file_name: file.name.slice(0, 200), is_cover: !hasCover })
      if (row.error) {
        await sb.storage.from('car-files').remove([path])
        throw row.error
      }
      hasCover = true
    } catch {
      failed++
    }
  }
  return failed
}
