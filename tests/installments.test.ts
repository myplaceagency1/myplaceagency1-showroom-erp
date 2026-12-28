import { describe, expect, it } from 'vitest'
import { buildRows, flatMarkup, plusMonths, rowState, sumRows } from '@/lib/installments'

describe('الأقساط', () => {
  it('600 ألف بنسبة 20% على سنتين = 35 ألف في الشهر', () => {
    const mk = flatMarkup(600000, 20, 24, 1)
    expect(mk).toBe(240000)
    const rows = buildRows(600000 + mk, 24, '2027-01-31', 1)
    expect(rows).toHaveLength(24)
    expect(new Set(rows.map((r) => r.amount))).toEqual(new Set([35000]))
    expect(rows[1].due).toBe('2027-02-28')
    expect(rows[2].due).toBe('2027-03-31')
  })
  it('الكسور بتتحط في آخر قسط والمجموع مظبوط', () => {
    const rows = buildRows(100000, 3, '2027-01-01', 1)
    expect(rows[2].amount).toBe(33333.34)
    expect(sumRows(rows)).toBe(100000)
  })
  it('كل 3 شهور وعبور السنة', () => {
    expect(flatMarkup(100000, 12, 4, 3)).toBe(12000)
    expect(plusMonths('2026-11-30', 3)).toBe('2027-02-28')
  })
  it('مدخلات ناقصة = جدول فاضي', () => {
    expect(buildRows(0, 12, '2027-01-01', 1)).toEqual([])
    expect(buildRows(100, 2.5, '2027-01-01', 1)).toEqual([])
    expect(buildRows(100, 2, '', 1)).toEqual([])
  })
  it('حالة القسط', () => {
    const r = { remaining: 10, paid: 0, due_date: '2027-01-01', cheque: null }
    expect(rowState(r, '2027-01-02').label).toBe('متأخر')
    expect(rowState({ ...r, cheque: '1' }, '2027-01-02').label).toBe('شيك تحت التحصيل')
    expect(rowState({ ...r, remaining: 0 }, '2027-01-02').label).toBe('مدفوع')
  })
})
