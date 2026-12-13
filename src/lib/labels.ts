export const carStatusLabel: Record<string, string> = {
  draft: 'مسودة',
  available: 'متاحة',
  reserved: 'محجوزة',
  sold: 'مباعة',
  in_maintenance: 'في الصيانة',
  returned_to_owner: 'رجعت لصاحبها',
}
export const carStatusTone: Record<string, Tone> = {
  draft: 'gray',
  available: 'green',
  reserved: 'amber',
  sold: 'blue',
  in_maintenance: 'amber',
  returned_to_owner: 'gray',
}
export const ownershipLabel: Record<string, string> = { owned: 'ملك المعرض', consignment: 'أمانة' }
export const conditionLabel: Record<string, string> = { new: 'جديدة', used: 'مستعملة' }
export const roleLabel: Record<string, string> = {
  owner: 'مالك',
  manager: 'مدير',
  accountant: 'محاسب',
  sales: 'بائع',
  viewer: 'مشاهد',
}
export const saleTypeLabel: Record<string, string> = { cash: 'كاش', financed: 'تمويل', deferred: 'آجل' }
export const docStatusLabel: Record<string, string> = { draft: 'مسودة', posted: 'مرحّل', cancelled: 'ملغي' }
export const docStatusTone: Record<string, Tone> = { draft: 'gray', posted: 'green', cancelled: 'red' }
export const methodLabel: Record<string, string> = {
  cash: 'نقدي',
  bank_transfer: 'تحويل بنكي',
  instapay: 'إنستاباي',
  card: 'كارت',
}
export const boxKindLabel: Record<string, string> = { cash: 'خزنة نقدية', bank: 'حساب بنكي', wallet: 'محفظة' }
export const expenseLabel: Record<string, string> = {
  maintenance: 'صيانة',
  transport: 'نقل',
  licensing: 'ترخيص',
  cleaning: 'تلميع وتنظيف',
  inspection: 'فحص',
  other: 'أخرى',
}
export const reservationStatusLabel: Record<string, string> = {
  active: 'نشط',
  converted: 'تحول لبيع',
  refunded: 'اترد العربون',
  forfeited: 'العربون اتصادر',
  expired: 'انتهى',
}
export const partyFlags = [
  ['is_customer', 'عميل'],
  ['is_showroom', 'معرض'],
  ['is_supplier', 'مورد'],
  ['is_agent', 'وكيل'],
  ['is_financier', 'جهة تمويل'],
  ['is_broker', 'سمسار'],
] as const

export type Tone = 'gray' | 'green' | 'amber' | 'blue' | 'red'

export const leadStageLabel: Record<string, string> = {
  new: 'جديد',
  contacted: 'اتكلمنا معاه',
  visit: 'زار المعرض',
  test_drive: 'جرب العربية',
  negotiation: 'تفاوض',
  won: 'اشترى',
  lost: 'ما اشتراش',
}
export const leadStageTone: Record<string, Tone> = {
  new: 'blue',
  contacted: 'gray',
  visit: 'gray',
  test_drive: 'amber',
  negotiation: 'amber',
  won: 'green',
  lost: 'red',
}
export const activeStages = ['new', 'contacted', 'visit', 'test_drive', 'negotiation'] as const
export const leadSourceLabel: Record<string, string> = {
  facebook: 'فيسبوك',
  instagram: 'إنستجرام',
  whatsapp: 'واتساب',
  walk_in: 'زيارة للمعرض',
  phone: 'مكالمة',
  referral: 'ترشيح',
  website: 'الموقع',
  other: 'أخرى',
}
export const activityLabel: Record<string, string> = {
  call: 'مكالمة',
  whatsapp: 'واتساب',
  visit: 'زيارة',
  test_drive: 'تجربة قيادة',
  offer: 'عرض سعر',
  note: 'ملاحظة',
}

export const commissionTypeLabel: Record<string, string> = {
  none: 'من غير عمولة',
  percent_price: 'نسبة من سعر البيع',
  percent_profit: 'نسبة من ربح العربية',
  fixed_per_car: 'مبلغ ثابت لكل عربية',
}

export const moduleLabel: Record<string, string> = {
  dashboard: 'لوحة التحكم',
  cars: 'العربيات',
  purchases: 'المشتريات',
  expenses: 'مصاريف العربيات',
  reservations: 'الحجوزات',
  sales: 'المبيعات',
  crm: 'إدارة العملاء',
  parties: 'الأطراف',
  payments: 'المقبوضات والمدفوعات',
  settlements: 'المقاصة',
  cash_boxes: 'الخزن والبنوك',
  accounting: 'الحسابات والقيود',
  reports: 'التقارير',
  payroll: 'المرتبات',
  settings: 'الإعدادات',
  users: 'الموظفين والصلاحيات',
}
export const actionLabel: Record<string, string> = {
  view: 'عرض',
  create: 'إضافة',
  edit: 'تعديل',
  delete: 'حذف',
  post: 'اعتماد',
}
export const memberStatusLabel: Record<string, string> = { active: 'نشط', suspended: 'موقوف', disabled: 'معطل' }
export const memberStatusTone: Record<string, Tone> = { active: 'green', suspended: 'amber', disabled: 'red' }
