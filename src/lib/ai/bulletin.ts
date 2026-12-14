import 'server-only'
import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AI_MODEL, aiClient } from './client'

type Brand = { id: string; name_en: string; name_ar: string }
type Found = { model: string; trim: string; model_year: number; price_egp: number; source_url: string }

const SUBMIT_PRICES: Anthropic.Tool = {
  name: 'submit_prices',
  description: 'Submit the official Egyptian market prices you found. One item per model + trim + model year.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            model: { type: 'string', description: 'Model name in English, e.g. "Elantra"' },
            trim: { type: 'string', description: 'Trim/grade as written by the agent, empty string if single trim' },
            model_year: { type: 'integer' },
            price_egp: { type: 'number', description: 'Official price in EGP, digits only' },
            source_url: { type: 'string', description: 'The page where this price is stated' },
          },
          required: ['model', 'trim', 'model_year', 'price_egp', 'source_url'],
        },
      },
    },
    required: ['items'],
  },
}

/**
 * بيدور على النت على الأسعار الرسمية لماركة في مصر، ويحط اللي اتغير أو الجديد في قائمة المراجعة.
 * مابينشرش حاجة لوحده.
 */
export async function refreshBrandPrices(db: SupabaseClient, brand: Brand): Promise<{ found: number; queued: number; error?: string }> {
  const ai = aiClient()
  if (!ai) return { found: 0, queued: 0, error: 'not_configured' }
  const slug = brand.name_en.trim().toLowerCase().replace(/\s+/g, '-').replace(/-benz$/, '')
  const start = `https://www.contactcars.com/ar/new-cars/${slug}`
  const tools = [
    { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 8, allowed_domains: ['contactcars.com', 'www.contactcars.com'] },
    { type: 'web_search_20260318', name: 'web_search', max_uses: 3, allowed_domains: ['contactcars.com', 'www.contactcars.com'] },
    SUBMIT_PRICES,
  ] as unknown as Anthropic.Tool[]
  const system =
    'You collect official new-car prices in Egypt for a price bulletin used by car showrooms. ' +
    'Your ONLY source is ContactCars (contactcars.com). Use the official agent price ("السعر الرسمي" / "سعر الوكيل" / "Official Price"), ' +
    'never the market average ("متوسط سعر السوق"), never dealer ads, and skip rows labelled "other trims" / "فئات اخرى". ' +
    'Only include prices you actually read on a ContactCars page in this session, with that page as source_url. Never estimate. ' +
    'Prices are in Egyptian pounds (EGP). When done, call submit_prices exactly once.'
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content:
        `Open ${start} (the ContactCars price list for ${brand.name_en} / ${brand.name_ar}). If it does not load, search contactcars.com for the brand's new-car price page. ` +
        'Read every model, trim and model year with an official price, follow pagination if there is more than one page, then call submit_prices. ' +
        'Write model and trim names in English as the agent writes them.',
    },
  ]
  let res = await ai.messages.create({ model: AI_MODEL, max_tokens: 12000, tools, system, messages })
  // الأدوات اللي بتشتغل على سيرفرات Anthropic ممكن توقف في النص وتستنى نكمّل
  for (let i = 0; i < 3 && res.stop_reason === 'pause_turn'; i++) {
    messages.push({ role: 'assistant', content: res.content })
    res = await ai.messages.create({ model: AI_MODEL, max_tokens: 12000, tools, system, messages })
  }
  const call = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use' && b.name === 'submit_prices')
  const items = ((call?.input as { items?: Found[] })?.items ?? []).filter(
    (i) => i.model && Number.isFinite(i.price_egp) && i.price_egp > 50000 && i.price_egp < 100_000_000 && /^https:\/\/(www\.)?contactcars\.com\//.test(i.source_url ?? ''),
  )
  const { data: current } = await db.from('bulletin_models').select('model, trim, model_year, price').eq('brand_id', brand.id)
  const key = (m: { model: string; trim: string; model_year: number }) => `${m.model.trim().toLowerCase()}|${(m.trim ?? '').trim().toLowerCase()}|${m.model_year}`
  const cur = new Map((current ?? []).map((m) => [key(m), m.price as number | null]))
  const queue = items
    .filter((i) => Number(cur.get(key(i)) ?? -1) !== Math.round(i.price_egp))
    .map((i) => ({
      brand_id: brand.id,
      model: i.model.trim(),
      trim: (i.trim ?? '').trim(),
      model_year: i.model_year,
      price: Math.round(i.price_egp),
      old_price: cur.get(key(i)) ?? null,
      source_url: i.source_url,
    }))
  if (queue.length) {
    // مانكررش نفس الاقتراح لو لسه مستني مراجعة
    await db.from('bulletin_pending').delete().eq('brand_id', brand.id).eq('status', 'pending')
    await db.from('bulletin_pending').insert(queue)
  }
  await db.from('bulletin_brands').update({ refreshed_at: new Date().toISOString() }).eq('id', brand.id)
  return { found: items.length, queued: queue.length }
}

const SUBMIT_NEWS: Anthropic.Tool = {
  name: 'submit_news',
  description: 'Submit recent Egyptian car market news items.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Headline in Arabic, your own words' },
            summary: { type: 'string', description: 'Two-sentence summary in Arabic, your own words (no copying)' },
            source_name: { type: 'string' },
            source_url: { type: 'string' },
            published_at: { type: 'string', description: 'YYYY-MM-DD' },
            brand_en: { type: 'string', description: 'Brand name in English if the news is about one brand, else empty' },
          },
          required: ['title', 'summary', 'source_name', 'source_url', 'published_at', 'brand_en'],
        },
      },
    },
    required: ['items'],
  },
}

/** أخبار سوق العربيات في مصر من آخر أسبوع، بتستنى مراجعة قبل النشر */
export async function refreshNews(db: SupabaseClient): Promise<{ queued: number; error?: string }> {
  const ai = aiClient()
  if (!ai) return { queued: 0, error: 'not_configured' }
  const res = await ai.messages.create({
    model: AI_MODEL,
    max_tokens: 6000,
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 } as unknown as Anthropic.Tool, SUBMIT_NEWS],
    system:
      'You curate a weekly news digest for Egyptian car showrooms: price changes, new model launches, agent changes, customs/tax rules, financing offers. ' +
      'Use only items from the last 10 days that you found in this search. Write titles and summaries in Arabic in your own words. Call submit_news once with up to 10 items.',
    messages: [{ role: 'user', content: 'Find this week\'s most important Egyptian car market news, then call submit_news.' }],
  })
  const call = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use' && b.name === 'submit_news')
  type N = { title: string; summary: string; source_name: string; source_url: string; published_at: string; brand_en: string }
  const items = ((call?.input as { items?: N[] })?.items ?? []).filter((n) => n.title && /^https?:\/\//.test(n.source_url ?? ''))
  if (!items.length) return { queued: 0 }
  const { data: brands } = await db.from('bulletin_brands').select('id, name_en')
  const bid = new Map((brands ?? []).map((b) => [b.name_en.toLowerCase(), b.id]))
  const rows = items.map((n) => ({
    title: n.title.slice(0, 300),
    summary: n.summary?.slice(0, 1000),
    source_name: n.source_name?.slice(0, 100),
    source_url: n.source_url,
    published_at: /^\d{4}-\d{2}-\d{2}$/.test(n.published_at) ? n.published_at : null,
    brand_id: bid.get((n.brand_en ?? '').toLowerCase()) ?? null,
    status: 'pending',
  }))
  const { data } = await db.from('bulletin_news').upsert(rows, { onConflict: 'source_url', ignoreDuplicates: true }).select('id')
  return { queued: data?.length ?? 0 }
}
