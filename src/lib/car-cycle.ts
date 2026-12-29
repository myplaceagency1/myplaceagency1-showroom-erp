/** بعد كام يوم العربية تتحسب راكدة */
export const STALE_DAYS = 60

export const daysSince = (day: string, today: string) => Math.max(0, Math.round((Date.parse(today) - Date.parse(day.slice(0, 10))) / 86400000))

/** بداية وجود العربية في المعرض: الشراء، أو استلام الأمانة، أو التسجيل */
export const stockSince = (c: { acquired_at?: string | null; consignment_received_at?: string | null; created_at: string }) =>
  c.acquired_at ?? c.consignment_received_at ?? c.created_at.slice(0, 10)

export const inspectionItems = {
  engine: 'الموتور',
  gearbox: 'الفتيس',
  body: 'الدهان والهيكل',
  suspension: 'العفشة',
  brakes: 'الفرامل',
  tires: 'الكاوتش',
  electrics: 'الكهربا',
  ac: 'التكييف',
  interior: 'الصالون',
  vin_match: 'مطابقة رقم الشاسيه',
} as const

export const inspectionStates = { good: 'سليم', repair: 'محتاج شغل', bad: 'عيب كبير', na: 'ما اتفحصش' } as const
export type InspectionItems = Record<string, { s: keyof typeof inspectionStates; n?: string }>

export const prepStatus = { todo: 'لسه', doing: 'شغالين عليه', done: 'خلص' } as const

export const deliveryItems = {
  license: 'الرخصة',
  contract: 'نسخة العقد',
  receipt: 'إيصال السداد',
  manual: 'كتيب العربية',
  spare: 'الاستبن',
  jack: 'الكوريك والعدة',
  triangle: 'المثلث وطفاية الحريق',
} as const

export const fuelLevels = { empty: 'على الآخر', quarter: 'ربع', half: 'نص', three_quarters: 'تلات أرباع', full: 'فل' } as const

export const transferStatus = { sent: 'في الطريق', received: 'اتستلمت', cancelled: 'ملغي' } as const
