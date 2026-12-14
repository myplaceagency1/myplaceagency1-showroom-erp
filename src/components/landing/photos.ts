/**
 * صور الصفحة التعريفية: صور حقيقية برخصة مجانية للاستخدام التجاري
 * (Pexels License و Unsplash License، مش محتاجة نسب للمصور، بس بنذكرهم في الفوتر احترامًا ليهم).
 * بتتعرض عن طريق next/image فـ Vercel بيصغّرها ويحوّلها WebP/AVIF حسب الشاشة.
 */
const pexels = (id: number) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=2400`

export const PHOTOS = {
  // بياع بيشرح لزوجين جوه صالة العرض — Antoni Shkraba على Pexels
  hero: { src: pexels(7144187), alt: 'بياع بيشرح لزوجين مواصفات عربية جوه صالة العرض', credit: 'Antoni Shkraba / Pexels' },
  // تسليم المفاتيح — Antoni Shkraba على Pexels
  keys: { src: pexels(7144174), alt: 'تسليم مفاتيح عربية جديدة لعميلة جوه المعرض', credit: 'Antoni Shkraba / Pexels' },
  // إتمام البيعة — Antoni Shkraba على Pexels
  deal: { src: pexels(7144207), alt: 'سلام وتسليم مفتاح بعد إتمام البيعة', credit: 'Antoni Shkraba / Pexels' },
  // صالة عرض حديثة — Kenjiro Yagi على Unsplash
  showroom: {
    src: 'https://images.unsplash.com/photo-1692406069831-0bb7ea297645?fm=jpg&q=80&w=2400&auto=format&fit=crop',
    alt: 'صالة عرض سيارات حديثة',
    credit: 'Kenjiro Yagi / Unsplash',
  },
  // بياعة بتسلم المفاتيح لعميل — Pexels
  handover: { src: pexels(4173191), alt: 'بياعة بتسلم مفاتيح العربية لعميل', credit: 'Pexels' },
} as const
