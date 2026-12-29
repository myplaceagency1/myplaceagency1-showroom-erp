import { inputCls } from '@/components/ui'
import { getLang, getT } from '@/lib/i18n'
import { BANKS, FINANCE_COMPANIES, directoryValue, institutionName, unregistered } from '@/lib/financiers'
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

/** جهات التمويل المتسجلة، وبعدها القايمة الجاهزة لو المستخدم يقدر يضيف أطراف */
export async function FinancierSelect({ name, financiers, withDirectory, defaultValue }: { name: string; financiers: Party[]; withDirectory: boolean; defaultValue?: string }) {
  const [t, lang] = await Promise.all([getT(), getLang()])
  const groups = withDirectory
    ? [
        { label: t('بنوك'), items: unregistered(BANKS, financiers) },
        { label: t('شركات تقسيط'), items: unregistered(FINANCE_COMPANIES, financiers) },
      ]
    : []
  return (
    <select name={name} required defaultValue={defaultValue ?? ''} className={inputCls}>
      <option value="">{t('اختار الجهة')}</option>
      {financiers.length > 0 && (
        <optgroup label={t('المتسجلة عندك')}>
          {financiers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
      )}
      {groups.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.items.map((i) => (
            <option key={i.key} value={directoryValue(i)}>
              {institutionName(i, lang)}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}

/** اقتراحات أسماء للخانات الحرة: اختار من القايمة أو اكتب أي اسم تاني */
export async function InstitutionList({ id, companies = false }: { id: string; companies?: boolean }) {
  const lang = await getLang()
  return (
    <datalist id={id}>
      {[...BANKS, ...(companies ? FINANCE_COMPANIES : [])].map((i) => (
        <option key={i.key} value={institutionName(i, lang)} />
      ))}
    </datalist>
  )
}
