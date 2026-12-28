import { getT, tf } from '@/lib/i18n'
import { Card, Field, Flash, PageHeader, inputCls, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, num, str } from '@/lib/form'
import { getPlatform, getSubscribers } from '@/lib/platform'
import { annualPrice } from '@/lib/pricing'
import { fmtMoney } from '@/lib/format'

async function savePlan(fd: FormData) {
  'use server'
  const { supabase } = await getPlatform()
  const id = str(fd, 'id')
  const row = { name: str(fd, 'name'), monthly_price: num(fd, 'monthly_price'), max_users: num(fd, 'max_users'), max_branches: num(fd, 'max_branches'), annual_discount: num(fd, 'annual_discount') ?? 0, annual_published: fd.get('annual_published') === 'on' }
  if (!row.name || row.monthly_price === null || row.monthly_price < 0) flash('/platform/plans', 'error', 'اكتب اسم الباقة وسعرها')
  if (row.annual_discount < 0 || row.annual_discount > 90) flash('/platform/plans', 'error', 'خصم السنوي من 0 لـ 90%')
  const { error } = id ? await supabase.from('plans').update(row).eq('id', id) : await supabase.from('plans').insert(row)
  if (error) flash('/platform/plans', 'error', dbError(error))
  flash('/platform/plans', 'ok', 'الباقة اتحفظت')
}

export default async function Plans({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase } = await getPlatform()
  const [{ data: plans }, subs] = await Promise.all([supabase.from('plans').select('*').order('monthly_price'), getSubscribers()])
  type Plan = { id?: string; name?: string; monthly_price?: number; max_users?: number | null; max_branches?: number | null; annual_discount?: number; annual_published?: boolean }
  const form = (p: Plan) => (
    <form action={savePlan} className="space-y-4">
      {p.id && <input type="hidden" name="id" value={p.id} />}
      <Field label={t('اسم الباقة')}><input name="name" required defaultValue={p.name ?? ''} className={inputCls} /></Field>
      <Field label={t('السعر في الشهر (ج.م)')}><input name="monthly_price" inputMode="decimal" required defaultValue={p.monthly_price ?? ''} className={inputCls} /></Field>
      <Field label={t('خصم الاشتراك السنوي %')}><input name="annual_discount" inputMode="decimal" defaultValue={Number(p.annual_discount ?? 0)} className={inputCls} /></Field>
      {p.id && <p className="text-sm text-gray-500">{tf(t, 'سعر السنة المحفوظ: {0} ج.م', fmtMoney(annualPrice(p.monthly_price ?? 0, p.annual_discount ?? 0)))}</p>}
      <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
        <input name="annual_published" type="checkbox" defaultChecked={p.annual_published ?? false} className="h-4 w-4" />
        {t('انشر السعر السنوي على صفحة الموقع')}
      </label>
      <div className="grid grid-cols-2 gap-4">
        <Field label={t('أقصى عدد مستخدمين')}><input name="max_users" type="number" min={1} placeholder={t('من غير حد')} defaultValue={p.max_users ?? ''} className={inputCls} /></Field>
        <Field label={t('أقصى عدد فروع')}><input name="max_branches" type="number" min={1} placeholder={t('من غير حد')} defaultValue={p.max_branches ?? ''} className={inputCls} /></Field>
      </div>
      <SubmitButton variant="secondary">{p.id ? t('حفظ') : t('إضافة باقة')}</SubmitButton>
    </form>
  )
  return (
    <>
      <PageHeader title={t('الباقات')} subtitle={t('حدود المستخدمين والفروع بتتطبق على المعارض أوتوماتيك. السعر الشهري والسنوي بيظهروا على صفحة الموقع من هنا.')} />
      <Flash sp={sp} />
      <div className="grid gap-6 md:grid-cols-2">
        {(plans ?? []).map((p) => (
          <Card key={p.id} title={t(p.name)} actions={<span className="text-sm text-gray-500">{tf(t, '{0} معرض', String(subs.filter((s) => s.plan_id === p.id).length))}</span>}>{form(p)}</Card>
        ))}
        <Card title={t('باقة جديدة')}>{form({})}</Card>
      </div>
    </>
  )
}
