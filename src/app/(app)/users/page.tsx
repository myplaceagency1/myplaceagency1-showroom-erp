import { getLang, getT, tf } from '@/lib/i18n'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { listBranches } from '@/lib/lookups'
import { Badge, Card, Field, Flash, LinkButton, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { memberStatusLabel, memberStatusTone } from '@/lib/labels'
import { fmtDate } from '@/lib/format'
import { addExisting, createEmployee } from './actions'

export type Member = {
  user_id: string
  email: string
  full_name: string | null
  phone: string | null
  username: string | null
  role_id: string
  role_key: string
  role_name_ar: string
  role_name_en: string
  status: string
  title: string | null
  department: string | null
  branch_id: string | null
  branch_name: string | null
  manager_user_id: string | null
  manager_name: string | null
  created_at: string
  last_sign_in_at: string | null
  managed_by_tenant: boolean
}

export default async function UsersPage({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('users', 'view')) redirect('/dashboard')
  const [{ data }, { data: roles }, branches] = await Promise.all([
    supabase.rpc('list_members', { p_tenant: tenantId }),
    supabase.from('roles').select('id, key, name_ar, name_en').eq('tenant_id', tenantId).order('created_at'),
    listBranches(supabase, tenantId),
  ])
  const members = (data ?? []) as Member[]
  const canEdit = allow('users', 'edit')
  const roleOptions = (roles ?? []).map((r) => (
    <option key={r.id} value={r.id}>
      {lang === 'en' ? r.name_en : r.name_ar}
    </option>
  ))
  const branchOptions = branches.map((b) => (
    <option key={b.id} value={b.id}>
      {b.name}
    </option>
  ))

  return (
    <>
      <PageHeader
        title={t('الموظفين')}
        subtitle={tf(t, '{0} موظف', members.length)}
        actions={canEdit && <LinkButton href="/users/roles" variant="secondary">{t('الأدوار والصلاحيات')}</LinkButton>}
      />
      <Flash sp={sp} />
      <Card className="mb-6">
        <Table head={[t('الموظف'), t('الدور'), t('المسمى والقسم'), t('الفرع'), t('المدير المباشر'), t('الحالة'), t('آخر دخول')]} empty={!members.length}>
          {members.map((m) => (
            <tr key={m.user_id} className="hover:bg-gray-50">
              <Td>
                <Link href={`/users/${m.user_id}`} className="font-semibold text-brand-700">
                  {m.full_name || m.email}
                </Link>
                <div className="text-xs text-gray-500" dir="ltr">
                  {m.username ? `@${m.username} · ` : ''}
                  {m.email}
                </div>
              </Td>
              <Td>{lang === 'en' ? m.role_name_en : m.role_name_ar}</Td>
              <Td>
                {m.title ?? '—'}
                {m.department && <div className="text-xs text-gray-500">{m.department}</div>}
              </Td>
              <Td>{m.branch_name ?? t('كل الفروع')}</Td>
              <Td>{m.manager_name ?? '—'}</Td>
              <Td>
                <Badge tone={memberStatusTone[m.status]}>{t(memberStatusLabel[m.status])}</Badge>
              </Td>
              <Td className="text-gray-600">{m.last_sign_in_at ? fmtDate(m.last_sign_in_at) : t('ما دخلش لسه')}</Td>
            </tr>
          ))}
        </Table>
      </Card>

      {canEdit && (
        <div className="grid gap-6 xl:grid-cols-3">
          <Card title={t('حساب موظف جديد')} className="xl:col-span-2">
            <form action={createEmployee} className="grid gap-4 sm:grid-cols-2">
              <Field label={t('الاسم')}>
                <input name="full_name" required className={inputCls} />
              </Field>
              <Field label={t('الإيميل')} hint={t('بيدخل بيه السيستم')}>
                <input name="email" type="email" required dir="ltr" className={inputCls} />
              </Field>
              <Field label={t('كلمة السر')} hint={t('8 حروف على الأقل، وبلّغها للموظف')}>
                <input name="password" type="text" minLength={8} required dir="ltr" className={inputCls} />
              </Field>
              <Field label={t('اسم المستخدم')} hint={t('حروف إنجليزي صغيرة وأرقام')}>
                <input name="username" dir="ltr" pattern="[a-z0-9_.]{3,32}" className={inputCls} />
              </Field>
              <Field label={t('رقم التليفون')}>
                <input name="phone" dir="ltr" className={inputCls} />
              </Field>
              <Field label={t('الدور')}>
                <select name="role_id" required className={inputCls} defaultValue={(roles ?? []).find((r) => r.key === 'sales')?.id}>
                  {roleOptions}
                </select>
              </Field>
              <Field label={t('المسمى الوظيفي')}>
                <input name="title" className={inputCls} />
              </Field>
              <Field label={t('القسم')}>
                <input name="department" className={inputCls} />
              </Field>
              <Field label={t('الفرع')}>
                <select name="branch_id" className={inputCls}>
                  <option value="">{t('كل الفروع')}</option>
                  {branchOptions}
                </select>
              </Field>
              <Field label={t('المدير المباشر')}>
                <select name="manager_user_id" className={inputCls}>
                  <option value="">—</option>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name || m.email}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <SubmitButton>{t('إنشاء الحساب')}</SubmitButton>
              </div>
            </form>
          </Card>
          <Card title={t('إضافة حد عنده حساب بالفعل')}>
            <form action={addExisting} className="space-y-4">
              <Field label={t('الإيميل')}>
                <input name="email" type="email" required dir="ltr" className={inputCls} />
              </Field>
              <Field label={t('الدور')}>
                <select name="role_id" required className={inputCls}>
                  {roleOptions}
                </select>
              </Field>
              <Field label={t('الفرع')}>
                <select name="branch_id" className={inputCls}>
                  <option value="">{t('كل الفروع')}</option>
                  {branchOptions}
                </select>
              </Field>
              <Field label={t('المسمى الوظيفي')}>
                <input name="title" className={inputCls} />
              </Field>
              <SubmitButton variant="secondary">{t('إضافة')}</SubmitButton>
            </form>
          </Card>
        </div>
      )}
    </>
  )
}
