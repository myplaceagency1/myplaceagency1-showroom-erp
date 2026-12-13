import Link from 'next/link'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getT } from '@/lib/i18n'
import { getContext } from '@/lib/context'
import { Badge, Card, Flash, LinkButton, PageHeader, type SP } from '@/components/ui'
import { SubmitButton } from '@/components/submit'
import { dbError, flash, str } from '@/lib/form'
import { adminClient } from '@/lib/supabase/admin'
import { sendWhatsAppText } from '@/lib/whatsapp/send'
import { fmtDate } from '@/lib/format'
import { utcToLocal } from '@/lib/tz'

async function toggleAgent(fd: FormData) {
  'use server'
  const { supabase } = await getContext()
  const id = str(fd, 'id')!
  const { error } = await supabase.from('wa_conversations').update({ agent_active: str(fd, 'on') === '1' }).eq('id', id)
  if (error) flash(`/crm/whatsapp?c=${id}`, 'error', dbError(error))
  revalidatePath('/crm/whatsapp')
}

async function sendReply(fd: FormData) {
  'use server'
  const { supabase, tenantId, user } = await getContext()
  const id = str(fd, 'id')!
  const body = str(fd, 'body')
  const back = `/crm/whatsapp?c=${id}`
  if (!body) flash(back, 'error', 'اكتب الرسالة')
  // التحديث ده بيأكد إن الموظف عنده صلاحية تعديل في إدارة العملاء
  const { data: conv, error } = await supabase.from('wa_conversations').update({ agent_active: false, unread: 0 }).eq('id', id).select('wa_id').single()
  if (error || !conv) flash(back, 'error', dbError(error))
  const db = adminClient()
  if (!db) flash(back, 'error', 'إرسال واتساب محتاج SUPABASE_SERVICE_ROLE_KEY في إعدادات الاستضافة')
  const { data: acc } = await db!.from('whatsapp_accounts').select('phone_number_id, access_token').eq('tenant_id', tenantId).single()
  if (!acc) flash(back, 'error', 'رقم واتساب مش مربوط')
  try {
    const waId = await sendWhatsAppText(acc!.phone_number_id, acc!.access_token, conv!.wa_id, body!)
    await db!.from('wa_messages').insert({ tenant_id: tenantId, conversation_id: id, direction: 'out', sender: 'staff', body, wa_message_id: waId, staff_user_id: user.id })
    await db!.from('wa_conversations').update({ last_message_at: new Date().toISOString() }).eq('id', id)
  } catch (e) {
    flash(back, 'error', `واتساب رفض الرسالة: ${(e as Error).message}`)
  }
  revalidatePath('/crm/whatsapp')
}

type Conv = { id: string; wa_id: string; name: string | null; lead_id: string | null; agent_active: boolean; unread: number; last_message_at: string }

export default async function WhatsAppInbox({ searchParams }: { searchParams: SP }) {
  const t = await getT()
  const sp = await searchParams
  const { supabase, tenantId, allow } = await getContext()
  if (!allow('crm')) redirect('/dashboard')
  const [{ data: convs }, { data: status }] = await Promise.all([
    supabase.from('wa_conversations').select('id, wa_id, name, lead_id, agent_active, unread, last_message_at').eq('tenant_id', tenantId).order('last_message_at', { ascending: false }).limit(100),
    supabase.rpc('whatsapp_status', { p_tenant: tenantId }),
  ])
  const list = (convs ?? []) as Conv[]
  const active = list.find((c) => c.id === sp.c) ?? list[0]
  const { data: msgs } = active
    ? await supabase.from('wa_messages').select('id, direction, sender, body, created_at').eq('conversation_id', active.id).order('created_at').limit(300)
    : { data: [] }
  if (active?.unread) await supabase.from('wa_conversations').update({ unread: 0 }).eq('id', active.id)
  const connected = !!(status as unknown[] | null)?.length
  const canEdit = allow('crm', 'edit')

  return (
    <>
      <PageHeader
        title={t('محادثات واتساب')}
        subtitle={t('الوكيل الذكي بيرد على العملاء ويسجلهم في إدارة العملاء، وتقدر تستلم أي محادثة بنفسك')}
        actions={allow('settings') && <LinkButton href="/settings#whatsapp" variant="secondary">{t('إعدادات الربط')}</LinkButton>}
      />
      <Flash sp={sp} />
      {!connected && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          {t('لسه مفيش رقم واتساب بيزنس مربوط. اربطه من الإعدادات، وبعدها المحادثات هتظهر هنا.')}
        </div>
      )}
      <div className="grid min-h-[60vh] gap-4 lg:grid-cols-[20rem_1fr]">
        <Card className="overflow-hidden">
          <div className="-m-5 divide-y divide-gray-100">
            {list.map((c) => (
              <Link key={c.id} href={`/crm/whatsapp?c=${c.id}`} className={`flex items-center gap-3 px-4 py-3 hover:bg-gray-50 ${active?.id === c.id ? 'bg-brand-50' : ''}`}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-green-100 text-sm font-bold text-green-700">
                  {(c.name || c.wa_id).slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.name || c.wa_id}</span>
                  <span className="block text-xs text-gray-500" dir="ltr">
                    +{c.wa_id}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="text-[11px] text-gray-400">{fmtDate(c.last_message_at)}</span>
                  {c.unread > 0 && <span className="rounded-full bg-green-600 px-1.5 text-[11px] font-bold text-white">{c.unread}</span>}
                </span>
              </Link>
            ))}
            {!list.length && <p className="p-6 text-center text-sm text-gray-500">{t('مفيش محادثات لسه')}</p>}
          </div>
        </Card>

        {active ? (
          <section className="flex flex-col rounded-xl border border-gray-200 bg-white">
            <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-5 py-3">
              <div className="me-auto">
                <div className="font-semibold">{active.name || active.wa_id}</div>
                <div className="text-xs text-gray-500" dir="ltr">
                  +{active.wa_id}
                </div>
              </div>
              {active.lead_id && (
                <Link href={`/crm/${active.lead_id}`} className="text-sm text-brand-700 hover:underline">
                  {t('ملف العميل')}
                </Link>
              )}
              <Badge tone={active.agent_active ? 'green' : 'gray'}>{t(active.agent_active ? 'الوكيل بيرد' : 'موظف مستلم المحادثة')}</Badge>
              {canEdit && (
                <form action={toggleAgent}>
                  <input type="hidden" name="id" value={active.id} />
                  <input type="hidden" name="on" value={active.agent_active ? '0' : '1'} />
                  <SubmitButton variant="secondary">{t(active.agent_active ? 'استلم المحادثة' : 'رجّعها للوكيل')}</SubmitButton>
                </form>
              )}
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto bg-gray-50 p-5" style={{ maxHeight: '60vh' }}>
              {(msgs ?? []).map((m) => (
                <div key={m.id} className={`flex ${m.direction === 'out' ? 'justify-end' : ''}`}>
                  <div
                    className={`max-w-[75%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${
                      m.direction === 'out' ? (m.sender === 'agent' ? 'bg-brand-600 text-white' : 'bg-green-600 text-white') : 'bg-white shadow-sm'
                    }`}
                  >
                    {m.body}
                    <div className="mt-1 text-[10px] opacity-70">
                      {m.sender === 'agent' ? t('الوكيل الذكي') : m.sender === 'staff' ? t('موظف') : ''} {utcToLocal(m.created_at).time}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {canEdit && connected && (
              <form action={sendReply} className="flex gap-2 border-t border-gray-100 p-3">
                <input type="hidden" name="id" value={active.id} />
                <input name="body" required placeholder={t('اكتب ردك… (الإرسال بيوقف الوكيل في المحادثة دي)')} className="flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm" />
                <SubmitButton>{t('إرسال')}</SubmitButton>
              </form>
            )}
          </section>
        ) : (
          <div />
        )}
      </div>
    </>
  )
}
