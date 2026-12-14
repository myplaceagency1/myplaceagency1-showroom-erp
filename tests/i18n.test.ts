import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { en } from '@/lib/i18n-en'
import { tf, translate } from '@/lib/i18n-shared'

describe('الترجمة', () => {
  it('العربي بيرجع زي ما هو', () => {
    expect(translate('ar', 'فواتير المبيعات')).toBe('فواتير المبيعات')
  })

  it('الإنجليزي بيترجم من القاموس', () => {
    expect(translate('en', 'فواتير المبيعات')).toBe(en['فواتير المبيعات'])
  })

  it('بيترجم أول جزء قبل النقطتين لو الجملة كلها مش في القاموس', () => {
    expect(translate('en', 'فواتير المبيعات: س')).toBe(`${en['فواتير المبيعات']}: س`)
  })

  it('tf بيحط المتغيرات مكانها', () => {
    expect(tf((s) => translate('en', s), 'صفحة {0} من {1} · {2} حركة', 2, 5, 230)).toBe('Page 2 of 5 · 230 events')
  })

  it('كل نص بيتمرر لـ t() في الواجهة له ترجمة إنجليزي', () => {
    const files: string[] = []
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = path.join(d, f)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.tsx?$/.test(f) && !p.includes('i18n-en')) files.push(p)
      }
    }
    walk(path.resolve(__dirname, '../src'))
    const missing = new Set<string>()
    // t('...') و tf(t, '...') بس، عشان نتجنب النصوص الداخلية
    const re = /\bt\(\s*'((?:[^'\\\n]|\\.)+)'\s*\)|\btf\(\s*t\s*,\s*'((?:[^'\\\n]|\\.)+)'/g
    for (const f of files) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(re)) {
        const s = (m[1] ?? m[2]).replace(/\\'/g, "'")
        if (/[؀-ۿ]/.test(s) && !en[s] && translate('en', s) === s) missing.add(`${path.relative(process.cwd(), f)}: ${s}`)
      }
    }
    expect([...missing]).toEqual([])
  })
})
