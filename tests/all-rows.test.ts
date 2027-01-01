import { describe, expect, it } from 'vitest'
import { allRows, inChunks } from '../src/lib/all-rows'

/** نفس سلوك قاعدة البيانات: 1000 صف بالكتير في الطلب */
const table = (n: number, log: string[] = []) => () => {
  const q = { order: (c: string) => (log.push(c), q), range: async (a: number, b: number) => ({ data: Array.from({ length: n }, (_, i) => ({ id: i })).slice(a, Math.min(b + 1, a + 1000)), error: null }) }
  return q
}

describe('قراية كل الصفوف', () => {
  it('بتكمل بعد أول 1000 صف من غير تكرار', async () => {
    const { data } = await allRows<{ id: number }>(table(2500))
    expect(new Set(data.map((r) => r.id)).size).toBe(2500)
  })
  it('عدد بيقسم على 1000 بالظبط', async () => expect((await allRows(table(2000))).data).toHaveLength(2000))
  it('بترتب بالأعمدة المطلوبة', async () => {
    const log: string[] = []
    await allRows(table(1, log), ['party_id'])
    expect(log).toEqual(['party_id'])
  })
  it('بترجّع الخطأ', async () => {
    const q = { order: () => q, range: async () => ({ data: null, error: 'x' }) }
    expect((await allRows(() => q)).error).toBe('x')
  })
  it('بتقسم الأرقام الكتير على طلبات', async () => {
    const sizes: number[] = []
    const out = await inChunks(Array.from({ length: 400 }, (_, i) => String(i)), async (p) => (sizes.push(p.length), { data: p }))
    expect(sizes).toEqual([150, 150, 100])
    expect(out).toHaveLength(400)
  })
})
