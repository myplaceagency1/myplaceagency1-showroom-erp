import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getT, tf } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, PageHeader, Td, inputCls, type SP } from '@/components/ui'
import { ExportButton } from '@/components/export-button'
import { TZ, localToUtc, addDays, todayLocal } from '@/lib/tz'

const PAGE = 50

const TABLES: Record<string, [label: string, href?: string]> = {
  cars: ['السيارات', '/cars/'],
  sales: ['المبيعات', '/sales/'],
  payments: ['سندات القبض والصرف'],
  parties: ['العملاء والموردين', '/parties/'],
  leads: ['العملاء المحتملين', '/crm/'],
  reservations: ['الحجوزات'],
  car_purchases: ['مشتريات السيارات'],
  car_expenses: ['مصاريف السيارات'],
  car_inspections: ['فحص السيارات'],
  car_prep_tasks: ['مهام التجهيز'],
  car_transfers: ['النقل بين الفروع'],
  sale_deliveries: ['محاضر التسليم'],
  appointments: ['المواعيد', '/calendar/'],
  import_orders: ['طلبات الاستيراد', '/imports/'],
  finance_docs: ['رأس المال والعهد والسلف'],
  cheques: ['الشيكات'],
  settlements: ['المقاصات'],
  cash_boxes: ['الخزائن والحسابات البنكية'],
  accounts: ['دليل الحسابات'],
  memberships: ['الموظفين'],
  roles: ['الأدوار والصلاحيات'],
  employee_pay: ['بيانات الرواتب'],
}

const FIELDS: Record<string, string> = {
  status: 'الحالة',
  stage: 'المرحلة',
  name: 'الاسم',
  full_name: 'الاسم',
  phone: 'التليفون',
  sale_price: 'سعر البيع',
  asking_price: 'السعر المطلوب',
  amount: 'المبلغ',
  notes: 'ملاحظات',
  make: 'الماركة',
  model: 'الموديل',
  model_year: 'سنة الصنع',
  vin: 'رقم الشاسيه',
  color: 'اللون',
  mileage_km: 'العداد',
  plate_no: 'رقم اللوحة',
  assigned_to: 'المسؤول',
  role_id: 'الدور',
  permissions: 'الصلاحيات',
  interest_level: 'درجة الاهتمام',
  financed_amount: 'مبلغ التمويل',
  sale_type: 'طريقة البيع',
  method: 'طريقة الدفع',
  due_date: 'تاريخ الاستحقاق',
  starts_at: 'الموعد',
  base_salary: 'المرتب الأساسي',
  commission_rate: 'نسبة العمولة',
  deposit: 'العربون',
  expires_at: 'ينتهي في',
  description: 'البيان',
}
const SKIP = new Set(['id', 'tenant_id', 'created_at', 'updated_at', 'created_by', 'search', 'fts'])

type Row = {
  id: number
  table_name: string
  row_id: string
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  actor: string | null
  at: string
}

const show = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'object') return JSON.stringify(v).slice(0, 40)
  const s = String(v)
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return new Date(s).toLocaleString('en-GB', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' })
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/.test(s)) return '…' + s.slice(-4)
  return s.length > 40 ? s.slice(0, 40) + '…' : s
}

function rowLabel(d: Record<string, unknown> | null) {
  if (!d) return ''
  if (d.make) return `${d.make} ${d.model ?? ''} ${d.model_year ?? ''}`.trim()
  for (const k of ['name', 'full_name', 'title', 'description', 'customer_name']) if (d[k]) return String(d[k])
  if (d.amount) return Number(d.amount).toLocaleString('en-US')
  return ''
}

export default async function AuditPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('users', 'edit')) redirect('/dashboard?error=' + encodeURIComponent('مش مسموحلك تشوف سجل الحركات'))

  const to = sp.to || todayLocal()
  const from = sp.from || addDays(to, -30)
  const page = Math.max(1, Number(sp.page) || 1)

  let q = supabase
    .from('audit_log')
    .select('id, table_name, row_id, action, old_data, new_data, actor, at', { count: 'exact' })
    .eq('tenant_id', tenantId)
    .gte('at', localToUtc(from).toISOString())
    .lt('at', localToUtc(addDays(to, 1)).toISOString())
    .order('at', { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1)
  if (sp.table) q = q.eq('table_name', sp.table)
  if (sp.user) q = q.eq('actor', sp.user)
  if (sp.action) q = q.eq('action', sp.action)

  const [{ data, count }, { data: members }] = await Promise.all([
    q,
    supabase.from('memberships').select('user_id').eq('tenant_id', tenantId),
  ])
  const ids = [...new Set([...(members ?? []).map((m) => m.user_id), ...(data ?? []).map((r) => r.actor).filter(Boolean)])] as string[]
  const { data: profs } = ids.length ? await supabase.from('profiles').select('id, full_name, username').in('id', ids) : { data: [] }
  const who = new Map((profs ?? []).map((p) => [p.id, p.full_name || p.username || '—']))
  const rows = (data ?? []) as Row[]
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE))

  const qs = (p: number) => {
    const u = new URLSearchParams()
    for (const [k, v] of Object.entries({ ...sp, page: String(p) })) if (v) u.set(k, v)
    return `/audit?${u}`
  }

  const actionBadge = {
    INSERT: <Badge tone="green">{t('إضافة')}</Badge>,
    UPDATE: <Badge tone="blue">{t('تعديل')}</Badge>,
    DELETE: <Badge tone="red">{t('حذف')}</Badge>,
  }

  return (
    <>
      <PageHeader title={t('سجل الحركات')} subtitle={t('مين عمل إيه وإمتى، على كل حاجة اتسجلت أو اتعدلت في السيستم')} actions={<ExportButton label={t('تصدير إكسيل')} />} />

      <form className="mb-4 grid gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 print:hidden">
        <input type="date" name="from" defaultValue={from} className={inputCls} aria-label={t('من')} />
        <input type="date" name="to" defaultValue={to} className={inputCls} aria-label={t('إلى')} />
        <select name="table" defaultValue={sp.table ?? ''} className={inputCls}>
          <option value="">{t('كل الأقسام')}</option>
          {Object.entries(TABLES).map(([k, [l]]) => (
            <option key={k} value={k}>
              {t(l)}
            </option>
          ))}
        </select>
        <select name="user" defaultValue={sp.user ?? ''} className={inputCls}>
          <option value="">{t('كل المستخدمين')}</option>
          {[...who].map(([id, n]) => (
            <option key={id} value={id}>
              {n}
            </option>
          ))}
        </select>
        <select name="action" defaultValue={sp.action ?? ''} className={inputCls}>
          <option value="">{t('كل العمليات')}</option>
          <option value="INSERT">{t('إضافة')}</option>
          <option value="UPDATE">{t('تعديل')}</option>
          <option value="DELETE">{t('حذف')}</option>
        </select>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">{t('عرض')}</button>
      </form>

      <Card>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">{t('مفيش حركات في الفترة دي بالفلاتر دي.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  {['الوقت', 'المستخدم', 'العملية', 'القسم', 'السجل', 'اللي اتغير'].map((h) => (
                    <th key={h} className="whitespace-nowrap px-3 py-2 text-start font-medium">
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r) => {
                  const [label, href] = TABLES[r.table_name] ?? [r.table_name]
                  const d = r.new_data ?? r.old_data
                  const changes =
                    r.action === 'UPDATE' && r.old_data && r.new_data
                      ? Object.keys(r.new_data).filter((k) => !SKIP.has(k) && JSON.stringify(r.old_data![k]) !== JSON.stringify(r.new_data![k]))
                      : []
                  const name = rowLabel(d) || '#' + String(r.row_id).slice(-4)
                  return (
                    <tr key={r.id} className="align-top">
                      <Td className="tabular-nums text-gray-600">
                        {new Date(r.at).toLocaleString('en-GB', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' })}
                      </Td>
                      <Td>{r.actor ? who.get(r.actor) ?? '—' : <span className="text-gray-400">{t('السيستم')}</span>}</Td>
                      <Td>{actionBadge[r.action]}</Td>
                      <Td>{t(label)}</Td>
                      <Td>
                        {href && r.action !== 'DELETE' ? (
                          <Link href={href + r.row_id} className="font-medium text-brand-700 hover:underline">
                            {name}
                          </Link>
                        ) : (
                          name
                        )}
                      </Td>
                      <td className="px-3 py-2.5 text-xs text-gray-600">
                        {r.action === 'UPDATE' ? (
                          changes.length ? (
                            <ul className="space-y-0.5">
                              {changes.slice(0, 4).map((k) => (
                                <li key={k}>
                                  <span className="font-medium text-gray-800">{t(FIELDS[k] ?? k)}:</span> <span className="line-through opacity-70">{show(r.old_data![k])}</span> ← {show(r.new_data![k])}
                                </li>
                              ))}
                              {changes.length > 4 && <li>{tf(t, 'و{0} حقول تانية', changes.length - 4)}</li>}
                            </ul>
                          ) : (
                            '—'
                          )
                        ) : (
                          t(r.action === 'INSERT' ? 'سجل جديد' : 'اتمسح')
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm print:hidden">
            <span className="text-gray-500">{tf(t, 'صفحة {0} من {1} · {2} حركة', page, pages, count ?? 0)}</span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link href={qs(page - 1)} className="rounded-lg border border-gray-300 px-3 py-1.5 hover:bg-gray-50">
                  {t('السابق')}
                </Link>
              )}
              {page < pages && (
                <Link href={qs(page + 1)} className="rounded-lg border border-gray-300 px-3 py-1.5 hover:bg-gray-50">
                  {t('التالي')}
                </Link>
              )}
            </div>
          </div>
        )}
      </Card>
    </>
  )
}
