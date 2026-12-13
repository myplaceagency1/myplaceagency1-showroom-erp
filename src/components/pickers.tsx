import { inputCls } from '@/components/ui'
import { getT } from '@/lib/i18n'
import type { Box, Party } from '@/lib/lookups'

export async function PartySelect({
  name,
  parties,
  required = true,
  placeholder = 'اختار الطرف',
  defaultValue,
}: {
  name: string
  parties: Party[]
  required?: boolean
  placeholder?: string
  defaultValue?: string
}) {
  const t = await getT()
  return (
    <select name={name} required={required} defaultValue={defaultValue ?? ''} className={inputCls}>
      <option value="">{t(placeholder)}</option>
      {parties.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {p.phone ? ` — ${p.phone}` : ''}
        </option>
      ))}
    </select>
  )
}

export function BoxSelect({ name, boxes, required = true }: { name: string; boxes: Box[]; required?: boolean }) {
  return (
    <select name={name} required={required} defaultValue={required ? boxes[0]?.id : ''} className={inputCls}>
      {!required && <option value="">—</option>}
      {boxes.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </select>
  )
}
