import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * عميل بمفتاح الخدمة (بيتخطى RLS). بيُستخدم بس في الويب هوك وإرسال رسائل واتساب.
 * المفتاح بيتحط في Vercel باسم SUPABASE_SERVICE_ROLE_KEY ومايتبعتش للمتصفح أبدًا.
 */
export function adminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) return null
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
