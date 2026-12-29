import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { en } from '@/lib/i18n-en'
import { LESSONS, LESSON_GROUPS, findLessons, labelsIn } from '@/lib/training'

const src = path.resolve(__dirname, '../src')
const ui: string[] = []
const walk = (d: string) => {
  for (const f of readdirSync(d)) {
    const p = path.join(d, f)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.tsx?$/.test(f) && !/i18n-en|training|landing/.test(p)) ui.push(readFileSync(p, 'utf8'))
  }
}
walk(src)
const all = ui.join('\n')

describe('دليل التدريب', () => {
  it('كل زرار أو خانة في الدليل موجود في الشاشات وله ترجمة', () => {
    const bad = new Set<string>()
    for (const l of LESSONS)
      for (const s of l.steps) {
        expect(labelsIn(s[1]).sort(), l.id).toEqual(labelsIn(s[0]).sort())
        for (const x of labelsIn(s[0])) if (!en[x] || !all.includes(`'${x}'`)) bad.add(`${l.id}: ${x}`)
      }
    expect([...bad]).toEqual([])
  })

  it('كل درس له صفحة موجودة ومجموعة ورقم مميز', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length)
    for (const l of LESSONS) {
      expect(LESSON_GROUPS[l.group]).toBeTruthy()
      expect(statSync(path.join(src, 'app/(app)', l.href.split('?')[0], 'page.tsx')).isFile()).toBe(true)
    }
  })

  it.each([
    ['ازاي ابيع عربية', 'sale'],
    ['عايز أضيف عربية جديدة', 'car-add'],
    ['العميل دفع عربون', 'reserve'],
    ['ازاي احصل قسط متأخر', 'installment-collect'],
    ['اعمل بيع بالتقسيط', 'installment-sale'],
    ['اسجل ايجار المعرض', 'expense'],
    ['احسب مرتبات الموظفين', 'payroll'],
    ['اضيف موظف جديد', 'employee'],
    ['كسبنا كام الشهر ده', 'reports'],
    ['العميل عايز يبدل عربيته', 'trade-in'],
    ['الشيك رجع', 'cheque'],
    ['how do I add a car', 'car-add'],
    ['اغير الباسورد', 'account'],
    ['اديت موظف عهدة', 'custody'],
    ['انقل عربية لفرع تاني', 'transfer'],
    ['اسلم العربية للعميل', 'delivery'],
    ['ازاي افحص العربية', 'inspect'],
    ['عربيات راكدة', 'stale'],
  ])('«%s» بيوصل لدرس %s', (q, id) => {
    expect(findLessons(q)[0]?.id).toBe(id)
  })

  it('سؤال برّه السيستم مالوش درس', () => {
    expect(findLessons('طريقة عمل المكرونة')).toEqual([])
  })
})
