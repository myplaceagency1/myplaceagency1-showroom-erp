/* eslint-disable @next/next/no-img-element */

// شعارات الماركات من car-logos-dataset (رخصة MIT)، محفوظة في public/brands
const FILES = new Set([
  'toyota', 'hyundai', 'kia', 'nissan', 'chery', 'mg', 'changan', 'geely', 'byd', 'chevrolet', 'mitsubishi', 'renault', 'peugeot', 'citroen', 'skoda', 'volkswagen',
  'suzuki', 'haval', 'jetour', 'baic', 'jac', 'xpeng', 'mercedes-benz', 'bmw', 'audi', 'jeep', 'ford', 'opel', 'proton', 'exeed', 'leapmotor', 'foton',
  'soueast', 'jaecoo', 'zeekr', 'dongfeng', 'bestune', 'mazda', 'omoda', 'avatr', 'deepal',
])

// الأسامي العربي والشائعة للماركة ← اسم الملف
const ALIAS: Record<string, string> = {
  تويوتا: 'toyota', هيونداي: 'hyundai', هيونداى: 'hyundai', كيا: 'kia', نيسان: 'nissan', شيري: 'chery', 'إم جي': 'mg', 'ام جي': 'mg', شانجان: 'changan',
  جيلي: 'geely', 'بي واي دي': 'byd', 'بي واى دى': 'byd', شيفروليه: 'chevrolet', ميتسوبيشي: 'mitsubishi', رينو: 'renault', بيجو: 'peugeot', سيتروين: 'citroen',
  سكودا: 'skoda', 'فولكس فاجن': 'volkswagen', فولكس: 'volkswagen', vw: 'volkswagen', سوزوكي: 'suzuki', هافال: 'haval', جيتور: 'jetour', بايك: 'baic', جاك: 'jac',
  'اكس بينج': 'xpeng', مرسيدس: 'mercedes-benz', 'مرسيدس بنز': 'mercedes-benz', mercedes: 'mercedes-benz', 'بي إم دبليو': 'bmw', 'بي ام دبليو': 'bmw', أودي: 'audi',
  اودي: 'audi', جيب: 'jeep', فورد: 'ford', أوبل: 'opel', اوبل: 'opel', بروتون: 'proton', إكسيد: 'exeed', اكسيد: 'exeed', 'ليب موتور': 'leapmotor', فوتون: 'foton',
  ساوايست: 'soueast', سوايست: 'soueast', سوإيست: 'soueast', جايكو: 'jaecoo', زيكر: 'zeekr', 'دونج فينج': 'dongfeng', 'دونغ فنغ': 'dongfeng',
  بستيون: 'bestune', مازدا: 'mazda', أومودا: 'omoda', اومودا: 'omoda', أفاتر: 'avatr', افاتر: 'avatr', ديبال: 'deepal',
}

export const brandSlug = (name: string) => {
  const n = name.trim().toLowerCase()
  return ALIAS[n] ?? n.replace(/\s+/g, '-')
}

/** فيه شعار للماركة دي؟ */
export const hasBrandLogo = (name: string | null | undefined) => !!name && FILES.has(brandSlug(name))

/** شعار الماركة على خلفية بيضا دايمًا علشان يبان في الوضع الغامق كمان */
export function BrandLogo({ nameEn, className = 'h-10 w-10' }: { nameEn: string; className?: string }) {
  const slug = brandSlug(nameEn)
  if (!FILES.has(slug))
    return (
      <span className={`grid shrink-0 place-items-center rounded-lg bg-[#fff] text-xs font-bold text-[#374151] ring-1 ring-black/5 ${className}`}>
        {nameEn.slice(0, 2).toUpperCase()}
      </span>
    )
  return (
    <span className={`grid shrink-0 place-items-center rounded-lg bg-[#fff] p-1.5 ring-1 ring-black/5 ${className}`}>
      <img src={`/brands/${slug}.png`} alt={nameEn} loading="lazy" className="max-h-full max-w-full object-contain" />
    </span>
  )
}
