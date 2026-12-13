import Anthropic from '@anthropic-ai/sdk'

/** مفتاح Anthropic بيتحط في متغيرات البيئة على Vercel باسم ANTHROPIC_API_KEY */
export function aiClient(): Anthropic | null {
  const key = process.env.ANTHROPIC_API_KEY
  return key ? new Anthropic({ apiKey: key }) : null
}

export const AI_MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5'

export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY

/** يجمع النصوص من رد الموديل */
export function textOf(content: Anthropic.ContentBlock[]) {
  return content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim()
}
