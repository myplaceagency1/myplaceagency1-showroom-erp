import { describe, expect, it } from 'vitest'
import { num, str, bool } from '@/lib/form'

const fd = (o: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}

describe('قراءة الفورم', () => {
  it('الأرقام بفواصل الآلاف بتتقري صح', () => {
    expect(num(fd({ x: '1,250,000' }), 'x')).toBe(1_250_000)
  })
  it('الخانة الفاضية بترجع null مش صفر', () => {
    expect(num(fd({ x: '  ' }), 'x')).toBeNull()
    expect(str(fd({ x: '' }), 'x')).toBeNull()
  })
  it('النص الغلط في خانة رقم بيرجع null', () => {
    expect(num(fd({ x: 'abc' }), 'x')).toBeNull()
  })
  it('checkbox', () => {
    expect(bool(fd({ x: 'on' }), 'x')).toBe(true)
    expect(bool(fd({}), 'x')).toBe(false)
  })
})
