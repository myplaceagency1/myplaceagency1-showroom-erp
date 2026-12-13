import { getLang, getT, tm } from '@/lib/i18n'
import { notFound, redirect } from 'next/navigation'
import { getContext } from '@/lib/context'
import { listBranches } from '@/lib/lookups'
import { Badge, Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { memberStatusLabel, memberStatusTone } from '@/lib/labels'
import { fmtDate } from '@/lib/format'
import { resetPassword, updateEmployee } from '../actions'
import type { Member } from '../page'

export default async function UserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const t = await getT()
  const lang = await getLang()
  const { id } = await params
  const sp = await searchParams
  const { supabase, tenantId, allow, user } = await getContext()
  if (!allow('users', 'view')) redirect('/dashboard')
  const [{ data }, { data: roles }, branches] = await Promise.all([
    supabase.rpc('list_members', { p_tenant: tenantId }),
    supabase.from('roles').select('id, name_ar, name_en').eq('tenant_id', tenantId).order('created_at'),
    listBranches(supabase, tenantId),
  ])
  const members = (data ?? []) as Member[]
  const m = members.find((x) => x.user_id === id)
  if (!m) notFound()
  const canEdit = allow('users', 'edit')
  const hid = <input type="hidden" name="user_id" value={id} />

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {m.full_name || m.email}
            <Badge tone={memberStatusTone[m.status]}>{t(memberStatusLabel[m.status])}</Badge>
          </span>
        }
        subtitle={
          <>
            {lang === 'en' ? m.role_name_en : m.role_name_ar} · <span dir="ltr">{m.email}</span> {t('· اتعمل')} {fmtDate(m.created_at)} {t('· آخر دخول')}{' '}
            {m.last_sign_in_at ? fmtDate(m.last_sign_in_at) : t('لسه')}
          </>
        }
      />
      <Flash sp={sp} />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title={t('بيانات الموظف')} className="xl:col-span-2">
          <form action={updateEmployee} className="grid gap-4 sm:grid-cols-2">
            {hid}
            <Field label={t('الاسم')} hint={m.managed_by_tenant ? undefined : t('الموظف بيعدّله من حسابه')}>
              <input name="full_name" defaultValue={m.full_name ?? ''} disabled={!m.managed_by_tenant || !canEdit} className={inputCls} />
            </Field>
            <Field label={t('رقم التليفون')}>
              <input name="phone" dir="ltr" defaultValue={m.phone ?? ''} disabled={!m.managed_by_tenant || !canEdit} className={inputCls} />
            </Field>
            <Field label={t('اسم المستخدم')}>
              <input name="username" dir="ltr" defaultValue={m.username ?? ''} pattern="[a-z0-9_.]{3,32}" disabled={!m.managed_by_tenant || !canEdit} className={inputCls} />
            </Field>
            <Field label={t('الدور')}>
              <select name="role_id" defaultValue={m.role_id} disabled={!canEdit} className={inputCls}>
                {(roles ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {lang === 'en' ? r.name_en : r.name_ar}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('المسمى الوظيفي')}>
              <input name="title" defaultValue={m.title ?? ''} disabled={!canEdit} className={inputCls} />
            </Field>
            <Field label={t('القسم')}>
              <input name="department" defaultValue={m.department ?? ''} disabled={!canEdit} className={inputCls} />
            </Field>
            <Field label={t('الفرع')}>
              <select name="branch_id" defaultValue={m.branch_id ?? ''} disabled={!canEdit} className={inputCls}>
                <option value="">{t('كل الفروع')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('المدير المباشر')}>
              <select name="manager_user_id" defaultValue={m.manager_user_id ?? ''} disabled={!canEdit} className={inputCls}>
                <option value="">—</option>
                {members
                  .filter((x) => x.user_id !== id)
                  .map((x) => (
                    <option key={x.user_id} value={x.user_id}>
                      {x.full_name || x.email}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t('حالة الحساب')} hint={t('الموقوف والمعطل ما يقدروش يدخلوا على المعرض')}>
              <select name="status" defaultValue={m.status} disabled={!canEdit || id === user.id} className={inputCls}>
                {Object.entries(tm(t, memberStatusLabel)).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            {id === user.id && <input type="hidden" name="status" value={m.status} />}
            {canEdit && (
              <div className="sm:col-span-2">
                <SubmitButton>{t('حفظ')}</SubmitButton>
              </div>
            )}
          </form>
        </Card>
        <Card title={t('كلمة السر')}>
          {m.managed_by_tenant && canEdit ? (
            <form action={resetPassword} className="space-y-3">
              {hid}
              <input name="password" type="text" minLength={8} required dir="ltr" placeholder={t('كلمة السر الجديدة')} className={inputCls} />
              <SubmitButton variant="secondary">{t('تغيير كلمة السر')}</SubmitButton>
            </form>
          ) : (
            <p className="text-sm text-gray-500">
              {t('الحساب ده مش متعمل من المعرض، فصاحبه بيغيّر كلمة السر بنفسه من صفحة "حسابي".')}
            </p>
          )}
        </Card>
      </div>
    </>
  )
}
