import { describe, expect, it } from 'vitest'
import { annualPrice } from '../src/lib/pricing'

describe('annualPrice', () => {
  it('applies the discount to 12 months', () => {
    expect(annualPrice(1500, 0)).toBe(18000)
    expect(annualPrice('3500.00', '20.00')).toBe(33600)
  })
})
