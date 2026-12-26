export const paperworkItems = {
  license: 'رخصة العربية',
  power_of_attorney: 'التوكيل',
  ownership_transfer: 'نقل الملكية',
  traffic_violations: 'المخالفات',
  inspection: 'تقرير الفحص',
} as const

export const paperworkStatus = {
  pending: 'لسه',
  in_progress: 'شغالين عليه',
  done: 'خلص',
  not_needed: 'مش مطلوب',
} as const

export const fileKinds = {
  license: 'رخصة',
  contract: 'عقد',
  power_of_attorney: 'توكيل',
  inspection: 'تقرير فحص',
  other: 'ورقة أخرى',
} as const
