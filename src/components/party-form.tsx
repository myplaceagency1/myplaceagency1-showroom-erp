import { getT } from '@/lib/i18n'
import { Field, inputCls } from '@/components/ui'
import { InstitutionList } from '@/components/pickers'
import { SubmitButton } from '@/components/submit'
import { partyFlags } from '@/lib/labels'

type P = Record<string, string | boolean | null>

export async function PartyForm({
  action,
  party,
  defaults,
  back,
  submit,
}: {
  action: (fd: FormData) => Promise<void>
  party?: P
  defaults?: string[]
  back?: string
  submit: string
}) {
  const t = await getT()
  const v = (k: string) => (party?.[k] as string | null) ?? ''
  const financier = party ? Boolean(party.is_financier) : defaults?.includes('is_financier')
  return (
    <form action={action} className="space-y-4">
      {party && <input type="hidden" name="id" value={String(party.id)} />}
      {back && <input type="hidden" name="back" value={back} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('الاسم')}>
          <input name="name" required defaultValue={v('name')} {...(financier ? { list: 'institutions', autoComplete: 'off' } : {})} className={inputCls} />
          {financier && <InstitutionList id="institutions" companies />}
        </Field>
        <Field label={t('التليفون')}>
          <input name="phone" dir="ltr" defaultValue={v('phone')} className={inputCls} />
        </Field>
        <Field label={t('تليفون تاني')}>
          <input name="alt_phone" dir="ltr" defaultValue={v('alt_phone')} className={inputCls} />
        </Field>
        <Field label={t('الإيميل')}>
          <input name="email" type="email" dir="ltr" defaultValue={v('email')} className={inputCls} />
        </Field>
        <Field label={t('الرقم القومي')}>
          <input name="national_id" dir="ltr" defaultValue={v('national_id')} className={inputCls} />
        </Field>
        <Field label={t('السجل التجاري')}>
          <input name="commercial_register" dir="ltr" defaultValue={v('commercial_register')} className={inputCls} />
        </Field>
      </div>
      <Field label={t('العنوان')}>
        <input name="address" defaultValue={v('address')} className={inputCls} />
      </Field>
      <div>
        <span className="mb-2 block text-sm font-medium text-gray-700">{t('صفة الطرف')}</span>
        <div className="flex flex-wrap gap-3">
          {partyFlags.map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm">
              <input
                type="checkbox"
                name={k}
                defaultChecked={party ? Boolean(party[k]) : defaults?.includes(k)}
              />
              {t(label)}
            </label>
          ))}
        </div>
      </div>
      <Field label={t('ملاحظات')}>
        <textarea name="notes" rows={2} defaultValue={v('notes')} className={inputCls} />
      </Field>
      <SubmitButton>{submit}</SubmitButton>
    </form>
  )
}
