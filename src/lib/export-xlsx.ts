'use client'

/**
 * تصدير جدول لملف إكسيل حقيقي (.xlsx) من المتصفح.
 * الأرقام بتتحفظ أرقام (مش نص) علشان المحاسب يقدر يجمع ويفلتر في إكسيل.
 */

// "1,250,000 ج.م" أو "-3.5" أو أرقام عربية ← رقم؛ غير كده يفضل نص
export function toNumber(s: string): number | null {
  const c = s
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[,\s٬]|ج\.م\.?|جنيه|EGP|LE/gi, '')
    .replace(/^\((.*)\)$/, '-$1')
  return /^-?\d+(\.\d+)?$/.test(c) ? Number(c) : null
}

export function safeFileName(name: string) {
  const day = new Date().toISOString().slice(0, 10)
  const base = name.replace(/[\\/:*?"<>|#&']+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'export'
  return `${base} ${day}.xlsx`
}

export function pageTitle() {
  return document.querySelector('main h1, h1')?.textContent?.trim() || document.title || 'export'
}

export async function downloadXlsx(head: string[], rows: string[][], name: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  // نشيل الأعمدة الفاضية في العنوان والصفوف (زي عمود الزراير)
  const keep = head.map((h) => h.trim() !== '')
  const cols = head.map((_, i) => i).filter((i) => keep[i])
  const header = cols.map((i) => ({ value: head[i] || '', fontWeight: 'bold' as const, backgroundColor: '#F3F4F6' }))
  const body = rows.map((r) =>
    cols.map((i) => {
      const v = (r[i] ?? '').replace(/\s+/g, ' ').trim()
      const n = toNumber(v)
      return n !== null ? { value: n, type: Number, format: Number.isInteger(n) ? '#,##0' : '#,##0.00' } : { value: v || null }
    }),
  )
  const widths = cols.map((i) => ({
    width: Math.min(45, Math.max(10, (head[i] ?? '').length + 2, ...rows.slice(0, 200).map((r) => (r[i] ?? '').length + 2))),
  }))
  const rtl = document.documentElement.dir === 'rtl'
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await writeXlsxFile([header, ...body] as any, { columns: widths, rightToLeft: rtl, stickyRowsCount: 1, sheet: 'Sheet1' }).toFile(safeFileName(name))
}

/** يقرا جدول HTML عادي ويصدره */
export async function exportHtmlTable(table: HTMLTableElement, name: string) {
  const head = [...(table.tHead?.rows[0]?.cells ?? [])].map((c) => c.textContent?.trim() ?? '')
  const rows = [...table.tBodies].flatMap((b) => [...b.rows]).map((tr) => [...tr.cells].map((c) => c.textContent?.trim() ?? ''))
  const foot = table.tFoot ? [...table.tFoot.rows].map((tr) => [...tr.cells].map((c) => c.textContent?.trim() ?? '')) : []
  await downloadXlsx(head, [...rows, ...foot], name)
}

/**
 * يصدّر كل الجداول اللي جوه عنصر واحد في شيت واحد.
 * الجدول ممكن يكون عليه data-export-prefix (JSON) بيتحط قدام كل صف،
 * والعنصر عليه data-export-prefix-head بعناوين الأعمدة دي. الصف اللي عليه data-export-skip بيتساب.
 */
export async function exportTablesIn(root: Element, name: string) {
  const tables = [...root.querySelectorAll('table')]
  if (!tables.length) return
  const prefixHead: string[] = JSON.parse((root as HTMLElement).dataset.exportPrefixHead ?? '[]')
  const head = [...prefixHead, ...[...(tables[0].tHead?.rows[0]?.cells ?? [])].map((c) => c.textContent?.trim() ?? '')]
  const rows: string[][] = []
  for (const tb of tables) {
    const prefix: string[] = JSON.parse(tb.dataset.exportPrefix ?? '[]')
    for (const body of tb.tBodies)
      for (const tr of body.rows) {
        if (tr.dataset.exportSkip !== undefined) continue
        rows.push([...prefix, ...[...tr.cells].map((c) => c.textContent?.trim() ?? '')])
      }
  }
  await downloadXlsx(head, rows, name)
}
