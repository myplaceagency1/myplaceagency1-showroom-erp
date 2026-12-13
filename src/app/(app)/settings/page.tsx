import { can, getContext } from '@/lib/context'
import { Card, Field, Flash, PageHeader, Table, Td, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { roleLabel } from '@/lib/labels'
import { dbError, flash, str } from '@/lib/form'

async function updateTenant(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase
    .from('tenants')
    .update({ name: str(fd, 'name'), commercial_register: str(fd, 'commercial_register'), tax_card: str(fd, 'tax_card') })
    .eq('id', tenantId)
  if (error) flash('/settings', 'error', dbError(error))
  flash('/settings', 'ok', 'اتحفظت بيانات المعرض')
}

async function addBranch(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase
    .from('branches')
    .insert({ tenant_id: tenantId, name: str(fd, 'name'), address: str(fd, 'address'), phone: str(fd, 'phone') })
  if (error) flash('/settings', 'error', dbError(error))
  flash('/settings', 'ok', 'اتضاف الفرع')
}

async function addMember(fd: FormData) {
  'use server'
  const { supabase, tenantId } = await getContext()
  const { error } = await supabase.rpc('add_member_by_email', {
    p_tenant: tenantId,
    p_email: str(fd, 'email'),
    p_role: str(fd, 'role') ?? 'sales',
  })
  if (error) flash('/settings', 'error', dbError(error))
  flash('/settings', 'ok', 'اتضاف المستخدم للمعرض')
}

async function toggleMember(fd: FormData) {
  'use server'
  const { supabase, tenantId, user } = await getContext()
  const uid = str(fd, 'user_id')
  if (uid === user.id) flash('/settings', 'error', 'مينفعش توقف حسابك')
  const { error } = await supabase
    .from('memberships')
    .update({ is_active: str(fd, 'active') === 'true' })
    .eq('tenant_id', tenantId)
    .eq('user_id', uid)
  if (error) flash('/settings', 'error', dbError(error))
  flash('/settings', 'ok', 'اتحدث المستخدم')
}

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const { supabase, tenantId, role, user } = await getContext()
  const [{ data: tenant }, { data: branches }, { data: members }] = await Promise.all([
    supabase.from('tenants').select('*').eq('id', tenantId).single(),
    supabase.from('branches').select('*').eq('tenant_id', tenantId).order('created_at'),
    can.admin(role) ? supabase.rpc('list_members', { p_tenant: tenantId }) : Promise.resolve({ data: [] }),
  ])
  const owner = can.owner(role)

  return (
    <>
      <PageHeader title="الإعدادات" />
      <Flash sp={sp} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="بيانات المعرض">
          <form action={updateTenant} className="space-y-4">
            <Field label="اسم المعرض">
              <input name="name" required defaultValue={tenant?.name} disabled={!owner} className={inputCls} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="السجل التجاري">
                <input name="commercial_register" defaultValue={tenant?.commercial_register ?? ''} disabled={!owner} className={inputCls} />
              </Field>
              <Field label="البطاقة الضريبية">
                <input name="tax_card" defaultValue={tenant?.tax_card ?? ''} disabled={!owner} className={inputCls} />
              </Field>
            </div>
            <p className="text-sm text-gray-500">
              الاشتراك: {tenant?.subscription_status === 'trial' ? 'فترة تجريبية' : tenant?.subscription_status}
            </p>
            {owner && <SubmitButton variant="secondary">حفظ</SubmitButton>}
          </form>
        </Card>

        <Card title="الفروع">
          <ul className="mb-4 space-y-1 text-sm">
            {(branches ?? []).map((b) => (
              <li key={b.id}>
                {b.name}
                {b.address && <span className="text-gray-500"> — {b.address}</span>}
              </li>
            ))}
          </ul>
          {can.admin(role) && (
            <form action={addBranch} className="grid gap-3 border-t border-gray-100 pt-4 sm:grid-cols-3">
              <input name="name" required placeholder="اسم الفرع" className={inputCls} />
              <input name="address" placeholder="العنوان" className={inputCls} />
              <SubmitButton variant="secondary">إضافة فرع</SubmitButton>
            </form>
          )}
        </Card>

        {can.admin(role) && (
          <Card title="المستخدمين والصلاحيات" className="xl:col-span-2">
            <Table head={['الاسم', 'الإيميل', 'الدور', 'الحالة', '']}>
              {((members ?? []) as { user_id: string; email: string; full_name: string; role: string; is_active: boolean }[]).map((m) => (
                <tr key={m.user_id}>
                  <Td>{m.full_name || '—'}</Td>
                  <Td>
                    <span dir="ltr">{m.email}</span>
                  </Td>
                  <Td>{roleLabel[m.role]}</Td>
                  <Td>{m.is_active ? 'نشط' : 'موقوف'}</Td>
                  <Td>
                    {owner && m.user_id !== user.id && (
                      <form action={toggleMember}>
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <input type="hidden" name="active" value={String(!m.is_active)} />
                        <button className="text-xs text-brand-700">{m.is_active ? 'إيقاف' : 'تفعيل'}</button>
                      </form>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
            {owner && (
              <form action={addMember} className="mt-5 grid gap-3 border-t border-gray-100 pt-5 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <input name="email" type="email" required dir="ltr" placeholder="email@example.com" className={inputCls} />
                </div>
                <select name="role" defaultValue="sales" className={inputCls}>
                  {Object.entries(roleLabel).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
                <SubmitButton variant="secondary">إضافة أو تغيير الدور</SubmitButton>
                <p className="text-xs text-gray-500 sm:col-span-4">
                  الشخص لازم يكون عامل حساب على السيستم الأول بنفس الإيميل. لو موجود، الإضافة بتغير دوره.
                </p>
              </form>
            )}
          </Card>
        )}
      </div>
    </>
  )
}
