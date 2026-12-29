import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * قايمة البنوك وشركات التقسيط في مصر (مراجعة ديسمبر 2026).
 * البنوك: قايمة البنوك المشتركة في شبكة المدفوعات اللحظية، ومعاهم وان بنك وبنك ناصر الاجتماعي.
 * الشركات: من بيانات الرقابة المالية وأخبار السوق، ومش حصر لكل المرخصين.
 * الأسماء بتتغير بالدمج والاستحواذ: عدّل الاسم هنا وسيب المفتاح زي ما هو، وحط الاسم القديم في aka.
 */
export type Institution = { key: string; ar: string; en: string; aka?: string[] }

export const BANKS: Institution[] = [
  { key: 'nbe', ar: 'البنك الأهلي المصري', en: 'National Bank of Egypt (NBE)' },
  { key: 'misr', ar: 'بنك مصر', en: 'Banque Misr' },
  { key: 'cairo', ar: 'بنك القاهرة', en: 'Banque du Caire' },
  { key: 'cib', ar: 'البنك التجاري الدولي (CIB)', en: 'Commercial International Bank (CIB)', aka: ['البنك التجاري الدولي', 'CIB'] },
  { key: 'qnb', ar: 'بنك QNB مصر', en: 'QNB Egypt', aka: ['QNB', 'بنك قطر الوطني الأهلي', 'QNB الأهلي'] },
  { key: 'alex', ar: 'بنك الإسكندرية', en: 'ALEXBANK' },
  { key: 'aaib', ar: 'البنك العربي الأفريقي الدولي', en: 'Arab African International Bank (AAIB)' },
  { key: 'hdb', ar: 'بنك التعمير والإسكان', en: 'Housing and Development Bank (HDB)' },
  { key: 'agri', ar: 'البنك الزراعي المصري', en: 'Agricultural Bank of Egypt' },
  { key: 'suez', ar: 'بنك قناة السويس', en: 'Suez Canal Bank' },
  { key: 'egbank', ar: 'البنك المصري الخليجي (EGBANK)', en: 'Egyptian Gulf Bank (EGBANK)', aka: ['البنك المصري الخليجي'] },
  { key: 'ebank', ar: 'البنك المصري لتنمية الصادرات', en: 'Export Development Bank of Egypt (EBank)' },
  { key: 'united', ar: 'المصرف المتحد', en: 'The United Bank' },
  { key: 'faisal', ar: 'بنك فيصل الإسلامي المصري', en: 'Faisal Islamic Bank of Egypt', aka: ['بنك فيصل الإسلامي'] },
  { key: 'adib', ar: 'مصرف أبوظبي الإسلامي', en: 'Abu Dhabi Islamic Bank (ADIB)' },
  { key: 'baraka', ar: 'بنك البركة', en: 'Al Baraka Bank Egypt' },
  { key: 'kfh', ar: 'بيت التمويل الكويتي - مصر', en: 'Kuwait Finance House Egypt (KFH)', aka: ['بيت التمويل الكويتي', 'البنك الأهلي المتحد'] },
  { key: 'fab', ar: 'بنك أبوظبي الأول مصر', en: 'First Abu Dhabi Bank Misr (FABMISR)', aka: ['بنك أبوظبي الأول'] },
  { key: 'adcb', ar: 'بنك أبوظبي التجاري', en: 'Abu Dhabi Commercial Bank Egypt (ADCB)' },
  { key: 'enbd', ar: 'بنك الإمارات دبي الوطني', en: 'Emirates NBD Egypt' },
  { key: 'mashreq', ar: 'بنك المشرق', en: 'Mashreq Egypt' },
  { key: 'nbk', ar: 'بنك الكويت الوطني', en: 'National Bank of Kuwait Egypt (NBK)' },
  { key: 'abk', ar: 'البنك الأهلي الكويتي', en: 'Al Ahli Bank of Kuwait Egypt (ABK)' },
  { key: 'agricole', ar: 'كريدي أجريكول مصر', en: 'Crédit Agricole Egypt', aka: ['كريدي أجريكول', 'بنك كريدي أجريكول'] },
  { key: 'hsbc', ar: 'بنك HSBC مصر', en: 'HSBC Bank Egypt', aka: ['HSBC'] },
  { key: 'attijari', ar: 'التجاري وفا بنك', en: 'Attijariwafa Bank Egypt' },
  { key: 'arab', ar: 'البنك العربي', en: 'Arab Bank Egypt' },
  { key: 'aib', ar: 'المصرف العربي الدولي', en: 'Arab International Bank (AIB)' },
  { key: 'saib', ar: 'بنك saib (الشركة المصرفية العربية الدولية)', en: 'saib Bank', aka: ['بنك saib', 'saib'] },
  { key: 'abc', ar: 'بنك ABC مصر', en: 'Bank ABC Egypt', aka: ['بنك ABC', 'المؤسسة العربية المصرفية'] },
  { key: 'nxt', ar: 'بنك نكست (Bank NXT)', en: 'Bank NXT', aka: ['بنك نكست', 'بنك الاستثمار العربي'] },
  { key: 'mid', ar: 'ميد بنك (MIDBANK)', en: 'MIDBANK', aka: ['ميد بنك'] },
  { key: 'idb', ar: 'بنك التنمية الصناعية', en: 'Industrial Development Bank (IDB)' },
  { key: 'ealb', ar: 'البنك العقاري المصري العربي', en: 'Egyptian Arab Land Bank' },
  { key: 'citi', ar: 'سيتي بنك', en: 'Citibank Egypt' },
  { key: 'onebank', ar: 'وان بنك (onebank)', en: 'onebank', aka: ['وان بنك'] },
  { key: 'nasser', ar: 'بنك ناصر الاجتماعي', en: 'Nasser Social Bank' },
]

export const FINANCE_COMPANIES: Institution[] = [
  { key: 'contact', ar: 'كونتكت', en: 'Contact', aka: ['كونتكت للتمويل', 'كونتكت للتمويل الاستهلاكي'] },
  { key: 'valu', ar: 'فاليو (valU)', en: 'valU', aka: ['فاليو', 'ڤاليو'] },
  { key: 'drive', ar: 'درايف', en: 'Drive Finance', aka: ['درايف للتمويل'] },
  { key: 'jameel', ar: 'جميل للتمويل مصر', en: 'Jameel Finance Egypt', aka: ['عبد اللطيف جميل', 'عبد اللطيف جميل للتمويل', 'جميل للتمويل'] },
  { key: 'souhoola', ar: 'سهولة', en: 'Souhoola' },
  { key: 'aman', ar: 'أمان', en: 'Aman', aka: ['أمان للتمويل الاستهلاكي', 'أمان للخدمات المالية'] },
  { key: 'mashroey', ar: 'مشروعي', en: 'Mashroey' },
  { key: 'mansour', ar: 'المنصور للسيارات (تقسيط)', en: 'Al-Mansour Automotive (installments)', aka: ['المنصور للسيارات'] },
  { key: 'halan', ar: 'حالًا', en: 'Halan', aka: ['حالا للتمويل الاستهلاكي'] },
  { key: 'premium', ar: 'بريميوم إنترناشونال', en: 'Premium International' },
  { key: 'blnk', ar: 'بلنك', en: 'Blnk' },
  { key: 'beltone', ar: 'بلتون (بل كاش)', en: 'Beltone (BelCash)', aka: ['بلتون', 'بل كاش'] },
  { key: 'rawag', ar: 'رواج للتمويل الاستهلاكي', en: 'Rawaj Consumer Finance', aka: ['رواج'] },
  { key: 'sky', ar: 'سكاي فاينانس', en: 'Sky Finance' },
  { key: 'forsa', ar: 'فرصة', en: 'Forsa' },
  { key: 'btech', ar: 'بي تك للتمويل', en: 'B.TECH Finance', aka: ['بي تك'] },
  { key: 'fawry', ar: 'فوري للتمويل الاستهلاكي', en: 'Fawry Consumer Finance', aka: ['فوري'] },
  { key: 'klivvr', ar: 'كليفر', en: 'Klivvr' },
  { key: 'telda', ar: 'تيلدا للتمويل الاستهلاكي', en: 'Telda Consumer Finance', aka: ['تيلدا'] },
]

const PREFIX = 'dir:'
export const directoryValue = (i: Institution) => PREFIX + i.key
export const institutionName = (i: Institution, lang: string) => (lang === 'en' ? i.en : i.ar)

/** توحيد الكتابة: الهمزات والتشكيل والمسافات، علشان «الاهلي» و«الأهلي» يبقوا نفس الاسم */
const norm = (s: string) =>
  s.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ڤ/g, 'ف').replace(/\s+/g, ' ').trim()

/** الاسم المتسجل هو نفس الجهة؟ بيقبل زيادة بعد شرطة أو قوس، زي «بنك مصر - تمويل السيارات» */
export function isSameInstitution(registered: string, i: Institution): boolean {
  const r = norm(registered)
  return [i.ar, i.en, ...(i.aka ?? [])].some((n) => {
    const x = norm(n)
    return r === x || [' -', '-', ' –', ' ('].some((sep) => r.startsWith(x + sep))
  })
}

/** الجهات اللي لسه مش متسجلة عند المعرض */
export const unregistered = (list: Institution[], registered: { name: string }[]) =>
  list.filter((i) => !registered.some((p) => isSameInstitution(p.name, i)))

/**
 * قيمة الاختيار: رقم طرف متسجل، أو جهة من القايمة الجاهزة.
 * الجهة الجاهزة بتتسجل طرف «جهة تمويل» أول مرة تتستخدم، وبعد كده بيتستخدم نفس الحساب.
 */
export async function resolveFinancier(
  sb: SupabaseClient,
  tenantId: string,
  value: string | null,
  lang: string,
): Promise<{ id: string | null; error?: { message?: string } }> {
  if (!value?.startsWith(PREFIX)) return { id: value }
  const found = [...BANKS, ...FINANCE_COMPANIES].find((i) => directoryValue(i) === value)
  if (!found) return { id: null }
  const { data: parties, error: readError } = await sb.from('parties').select('id, name').eq('tenant_id', tenantId).eq('is_financier', true).order('created_at')
  if (readError) return { id: null, error: readError }
  const existing = (parties ?? []).find((p) => isSameInstitution(p.name, found))
  if (existing) return { id: existing.id }
  const { data, error } = await sb.from('parties').insert({ tenant_id: tenantId, name: institutionName(found, lang), is_financier: true }).select('id').single()
  return error ? { id: null, error } : { id: data.id }
}
