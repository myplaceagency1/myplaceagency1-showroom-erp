'use client'

import { createBrowserClient } from '@supabase/ssr'

/** للرفع من المتصفح مباشرة على Storage (الصلاحيات من سياسات قاعدة البيانات) */
export const createClient = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
