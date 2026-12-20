import { getLang, getT, tm } from '@/lib/i18n'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { actionLabel, moduleLabel } from '@/lib/labels'
import { createRole, deleteRole, saveRole } from '../actions'

type RoleRow = { id: string; key: string; name_ar: string; name_en: string; is_system: boolean; permissions: Record<string, string[]> }

export default async function RolesPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('users', 'edit')) redirect('/users')
  const { data } = await supabase.from('roles').select('*').eq('tenant_id', tenantId).order('created_at')
  const roles = (data ?? []) as RoleRow[]
  const current = roles.find((r) => r.id === sp.role) ?? roles.find((r) => r.key === 'sales') ?? roles[0]
  const isOwner = current?.key === 'owner'

  return (
    <>
      <PageHeader title={t('الأدوار والصلاحيات')} subtitle={t('كل دور ليه صلاحيات منفصلة في كل قسم، مش بالمسمى الوظيفي')} />
      <Flash sp={sp} />
      <div className="grid gap-6 xl:grid-cols-4">
        <div className="space-y-4">
          <Card>
            <nav className="space-y-1">
              {roles.map((r) => (
                <Link
                  key={r.id}
                  href={`/users/roles?role=${r.id}`}
                  className={`block rounded-lg px-3 py-2 text-sm ${r.id === current?.id ? 'bg-brand-50 font-semibold text-brand-700' : 'hover:bg-gray-100'}`}
                >
                  {lang === 'en' ? r.name_en : r.name_ar}
                  {!r.is_system && <span className="ms-2 text-xs text-gray-500">{t('مخصص')}</span>}
                </Link>
              ))}
            </nav>
          </Card>
          <Card title={t('دور جديد')}>
            <form action={createRole} className="space-y-3">
              <input name="name_ar" required placeholder={t('اسم الدور بالعربي')} className={inputCls} />
              <input name="name_en" placeholder="Role name in English" dir="ltr" className={inputCls} />
              <Field label={t('ابدأ من صلاحيات')}>
                <select name="copy_from" className={inputCls} defaultValue={current?.id}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {lang === 'en' ? r.name_en : r.name_ar}
                    </option>
                  ))}
                </select>
              </Field>
              <SubmitButton variant="secondary">{t('إنشاء')}</SubmitButton>
            </form>
          </Card>
        </div>

        {current && (
          <Card title={lang === 'en' ? current.name_en : current.name_ar} className="xl:col-span-3">
            {isOwner && <p className="mb-4 text-sm text-gray-600">{t('مالك المعرض عنده كل الصلاحيات دايمًا، ومينفعش تتقلل.')}</p>}
            <form action={saveRole}>
              <input type="hidden" name="role_id" value={current.id} />
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <Field label={t('الاسم بالعربي')}>
                  <input name="name_ar" required defaultValue={current.name_ar} className={inputCls} />
                </Field>
                <Field label={t('الاسم بالإنجليزي')}>
                  <input name="name_en" required dir="ltr" defaultValue={current.name_en} className={inputCls} />
                </Field>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-gray-500">
                      <th className="px-3 py-2 text-start font-medium">{t('القسم')}</th>
                      {Object.values(tm(t, actionLabel)).map((a) => (
                        <th key={a} className="px-3 py-2 text-center font-medium">
                          {a}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {Object.entries(tm(t, moduleLabel)).map(([m, label]) => (
                      <tr key={m} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium">{label}</td>
                        {Object.keys(actionLabel).map((a) => (
                          <td key={a} className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              name={`${m}.${a}`}
                              defaultChecked={isOwner || Boolean(current.permissions[m]?.includes(a))}
                              disabled={isOwner}
                              className="h-4 w-4"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label className="mt-4 flex items-start gap-2 text-sm">
                <input type="checkbox" name="crm.all" defaultChecked={isOwner || Boolean(current.permissions.crm?.includes('all'))} disabled={isOwner} className="mt-0.5 h-4 w-4" />
                <span>
                  <b>{t('يشوف عملاء الكل في إدارة العملاء')}</b>
                  <span className="block text-xs text-gray-500">{t('من غيرها، الموظف بيشوف بس العملاء المحتملين المتسجلين باسمه أو اللي هو ضافهم، ومتابعاتهم.')}</span>
                </span>
              </label>
              <p className="mt-3 text-xs text-gray-500">
                {t('"اعتماد" يعني تأكيد الحركة المالية وترحيلها للحسابات، زي تأكيد استلام فلوس أو اعتماد صرف أو ترحيل بيع. أي صلاحية في قسم بتدّي عرض القسم تلقائيًا.')}
              </p>
              {!isOwner && (
                <div className="mt-4 flex gap-2">
                  <SubmitButton>{t('حفظ الصلاحيات')}</SubmitButton>
                </div>
              )}
            </form>
            {!current.is_system && (
              <form action={deleteRole} className="mt-3">
                <input type="hidden" name="role_id" value={current.id} />
                <SubmitButton variant="danger" confirm={t('تحذف الدور ده؟')}>
                  {t('حذف الدور')}
                </SubmitButton>
              </form>
            )}
          </Card>
        )}
      </div>
    </>
  )
}
