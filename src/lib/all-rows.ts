/**
 * قاعدة البيانات بترجّع 1000 صف بالكتير في الطلب الواحد ومن غير أي خطأ، فأي مجموع أو قايمة كاملة
 * لازم تتقري من هنا صفحة ورا صفحة. tie أعمدة بتثبّت الترتيب علشان مفيش صف يتكرر أو يقع بين صفحتين.
 */
const PAGE = 1000

type Res = { data: unknown; error: unknown }
type Query = { order(column: string): Query; range(from: number, to: number): PromiseLike<Res> }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function allRows<T = any>(make: () => unknown, tie: string[] = ['id']): Promise<{ data: T[]; error: unknown }> {
  const data: T[] = []
  for (let from = 0; ; from += PAGE) {
    const q = tie.reduce((x, c) => x.order(c), make() as Query)
    const r = await q.range(from, from + PAGE - 1)
    if (r.error) return { data, error: r.error }
    const rows = (r.data ?? []) as T[]
    data.push(...rows)
    if (rows.length < PAGE) return { data, error: null }
  }
}

/** ‎.in()‎ بمئات الأرقام بيعمل لينك أطول من المسموح والطلب بيفشل: نقسمه على طلبات صغيرة بالتوازي */
export async function inChunks<T>(ids: string[], get: (part: string[]) => PromiseLike<{ data: unknown }>, size = 150): Promise<T[]> {
  const parts: string[][] = []
  for (let i = 0; i < ids.length; i += size) parts.push(ids.slice(i, i + size))
  return (await Promise.all(parts.map(get))).flatMap((r) => (r.data ?? []) as T[])
}
