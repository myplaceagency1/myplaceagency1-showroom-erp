import { describe, expect, it } from 'vitest'
import { importTotals } from '@/app/(app)/imports/cost'

const base = { purchase_price_fc: null, fx_rate: null, shipping_cost: null, customs_cost: null, clearance_cost: null, other_costs: null, sale_price: null }

describe('importTotals — تكلفة طلب الاستيراد', () => {
  it('بيحوّل سعر الشراء بالعملة الأجنبية بسعر الصرف ويجمع المصاريف', () => {
    const r = importTotals({ ...base, purchase_price_fc: 30000, fx_rate: 50, shipping_cost: 80000, customs_cost: 400000, clearance_cost: 15000, other_costs: 5000 })
    expect(r.purchase).toBe(1_500_000)
    expect(r.total).toBe(2_000_000)
    expect(r.profit).toBeNull()
  })

  it('بيحسب الربح المتوقع لما يكون فيه سعر بيع', () => {
    const r = importTotals({ ...base, purchase_price_fc: 1_000_000, fx_rate: 1, sale_price: 1_250_000 })
    expect(r.profit).toBe(250_000)
  })

  it('لو مفيش سعر صرف بيعتبر السعر بالجنيه', () => {
    expect(importTotals({ ...base, purchase_price_fc: 900_000 }).purchase).toBe(900_000)
  })

  it('طلب فاضي تكلفته صفر', () => {
    expect(importTotals(base)).toEqual({ purchase: 0, total: 0, profit: null })
  })
})
