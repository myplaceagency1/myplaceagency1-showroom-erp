import { describe, expect, it } from 'vitest'
import { BANKS, FINANCE_COMPANIES, isSameInstitution, resolveFinancier, unregistered } from '@/lib/financiers'

const all = [...BANKS, ...FINANCE_COMPANIES]
const get = (k: string) => all.find((i) => i.key === k)!

function fakeDb(parties: { id: string; name: string }[]) {
  const inserted: Record<string, unknown>[] = []
  const read: Record<string, unknown> = {}
  Object.assign(read, { select: () => read, eq: () => read, order: async () => ({ data: parties, error: null }) })
  const sb = { from: () => ({ ...read, insert: (r: Record<string, unknown>) => (inserted.push(r), { select: () => ({ single: async () => ({ data: { id: 'new' }, error: null }) }) }) }) }
  return { sb: sb as never, inserted }
}

describe('البنوك وشركات التقسيط', () => {
  it('المفاتيح والأسماء مش مكررة، ومفيش جهة بتتلخبط مع التانية', () => {
    expect([BANKS.length, FINANCE_COMPANIES.length]).toEqual([37, 19])
    expect(new Set(all.map((i) => i.key)).size).toBe(all.length)
    for (const a of all) for (const n of [a.ar, a.en]) expect(all.filter((b) => isSameInstitution(n, b)).map((b) => b.key)).toEqual([a.key])
  })
  it('بيعرف الجهة المتسجلة قبل كده باسم قريب', () => {
    expect(isSameInstitution('بنك مصر - تمويل السيارات', get('misr'))).toBe(true)
    expect(isSameInstitution('البنك الاهلى المصرى', get('nbe'))).toBe(true)
    expect(isSameInstitution('البنك العربي الأفريقي الدولي', get('arab'))).toBe(false)
    expect(unregistered(BANKS, [{ name: 'بنك مصر - تمويل السيارات' }]).some((i) => i.key === 'misr')).toBe(false)
  })
  it('بيستخدم المتسجل، ويضيف الجديد مرة واحدة بصفة جهة تمويل', async () => {
    const a = fakeDb([{ id: 'p1', name: 'بنك مصر - تمويل السيارات' }])
    expect(await resolveFinancier(a.sb, 't', 'dir:misr', 'ar')).toEqual({ id: 'p1' })
    expect(a.inserted).toEqual([])
    expect(await resolveFinancier(a.sb, 't', 'dir:contact', 'ar')).toEqual({ id: 'new' })
    expect(a.inserted).toEqual([{ tenant_id: 't', name: 'كونتكت', is_financier: true }])
    expect(await resolveFinancier(a.sb, 't', 'some-uuid', 'ar')).toEqual({ id: 'some-uuid' })
    expect(await resolveFinancier(a.sb, 't', 'dir:nope', 'ar')).toEqual({ id: null })
  })
})
