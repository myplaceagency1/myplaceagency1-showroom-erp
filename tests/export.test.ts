import { describe, expect, it } from 'vitest'
import { safeFileName, toNumber } from '@/lib/export-xlsx'

describe('تصدير إكسيل', () => {
  it('المبالغ بالعملة بتتحول لأرقام', () => {
    expect(toNumber('1,250,000 ج.م')).toBe(1_250_000)
    expect(toNumber('2,399,990 EGP')).toBe(2_399_990)
    expect(toNumber('٨٦٬٥٠٠')).toBe(86_500)
    expect(toNumber('(5,000)')).toBe(-5000)
  })
  it('النصوص والتواريخ تفضل نص', () => {
    expect(toNumber('تويوتا كورولا')).toBeNull()
    expect(toNumber('2026-12-14')).toBeNull()
  })
  it('اسم الملف من غير رموز ممنوعة', () => {
    expect(safeFileName('القيود / اليومية: #1')).toMatch(/^القيود اليومية 1 \d{4}-\d{2}-\d{2}\.xlsx$/)
  })
})
