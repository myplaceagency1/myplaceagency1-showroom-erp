import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FAMILIES, NAV_GROUPS, buildNav, matchPath } from '@/lib/nav-families'

const listed = [...readFileSync('src/app/(app)/layout.tsx', 'utf8').matchAll(/^\s+\['(\/[^']+)', '/gm)].map((m) => m[1])
const page = (href: string) => ({ href, label: href, icon: 'home' })

describe('القايمة', () => {
  it('كل صفحة في القايمة ليها مكان واحد بالظبط', () => {
    const placed = FAMILIES.flatMap((f) => f.paths)
    expect(new Set(placed).size).toBe(placed.length)
    expect([...placed].sort()).toEqual([...listed].sort())
    expect(FAMILIES.every((f) => NAV_GROUPS.some((g) => g.id === f.group))).toBe(true)
  })
  it('المجموعة والقسم بيختفوا لو المستخدم مالوش صلاحية', () => {
    const nav = buildNav([page('/dashboard'), page('/cheques')])
    expect(nav.map((g) => g.id)).toEqual(['work', 'finance'])
    expect(nav[1].entries[0]).toMatchObject({ id: 'money', label: '/cheques' })
  })
  it('صفحة مش متصنفة ما بتضيعش', () => {
    expect(buildNav([page('/new-thing')])[0].entries[0].pages[0].href).toBe('/new-thing')
  })
  it('أطول مسار مطابق', () => {
    expect(matchPath('/cars/consignment/1', ['/cars', '/cars/consignment'])).toBe('/cars/consignment')
  })
})
