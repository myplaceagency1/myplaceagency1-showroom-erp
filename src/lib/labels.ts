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
export const saleTypeLabel: Record<string, string> = { cash: 'كاش', financed: 'تمويل', deferred: 'آجل', installment: 'تقسيط من المعرض' }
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
  ['is_partner', 'شريك'],
  ['is_employee', 'موظف'],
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
  calendar: 'التقويم والمواعيد',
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

export const apptKindLabel: Record<string, string> = {
  viewing: 'معاينة',
  test_drive: 'تجربة قيادة',
  delivery: 'تسليم عربية',
  follow_up: 'متابعة عميل',
  meeting: 'اجتماع',
  inspection: 'فحص',
  other: 'أخرى',
}
export const apptKindColor: Record<string, string> = {
  viewing: 'bg-sky-100 text-sky-800 border-sky-300',
  test_drive: 'bg-violet-100 text-violet-800 border-violet-300',
  delivery: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  follow_up: 'bg-amber-100 text-amber-900 border-amber-300',
  meeting: 'bg-gray-100 text-gray-800 border-gray-300',
  inspection: 'bg-orange-100 text-orange-800 border-orange-300',
  other: 'bg-gray-100 text-gray-700 border-gray-300',
}
export const apptStatusLabel: Record<string, string> = {
  scheduled: 'محدد',
  done: 'تم',
  cancelled: 'اتلغى',
  no_show: 'ما جاش',
}
export const apptStatusTone: Record<string, Tone> = { scheduled: 'blue', done: 'green', cancelled: 'gray', no_show: 'red' }

export const accountTypeLabel: Record<string, string> = {
  asset: 'أصول',
  liability: 'خصوم',
  equity: 'حقوق ملكية',
  revenue: 'إيرادات',
  expense: 'مصروفات',
}
/** الحسابات اللي طبيعتها مدينة (رصيدها = مدين - دائن) */
export const debitNature = (type: string) => type === 'asset' || type === 'expense'

export const sourceTypeLabel: Record<string, string> = {
  closing: 'إقفال سنة',
  depreciation: 'إهلاك',
  asset: 'أصل ثابت',
  installment: 'تقسيط',
  purchase: 'شراء عربية',
  car_expense: 'مصروف على عربية',
  sale: 'فاتورة بيع',
  payment: 'سند قبض / صرف',
  settlement: 'مقاصة',
  opening: 'رصيد افتتاحي',
  manual: 'قيد يدوي',
  reversal: 'قيد عكسي',
  payroll: 'رواتب',
}

export const callResultLabel: Record<string, string> = {
  answered: 'رد',
  no_answer: 'ما ردش',
  busy: 'مشغول / قفل',
  wrong_number: 'رقم غلط',
}
export const interestLabel: Record<string, string> = {
  very_interested: 'مهتم جدًا',
  interested: 'مهتم',
  thinking: 'محتاج يفكر',
  not_interested: 'مش مهتم',
}
export const interestTone: Record<string, Tone> = {
  very_interested: 'green',
  interested: 'blue',
  thinking: 'amber',
  not_interested: 'red',
}

export const importStatusLabel: Record<string, string> = {
  requested: 'طلب جديد',
  ordered: 'اتطلبت من المورد',
  shipped: 'اتشحنت',
  at_port: 'وصلت الميناء',
  customs: 'في الجمرك',
  arrived: 'وصلت المعرض',
  delivered: 'اتسلمت للعميل',
  cancelled: 'اتلغى',
}
export const importStatusTone: Record<string, Tone> = {
  requested: 'gray',
  ordered: 'blue',
  shipped: 'blue',
  at_port: 'amber',
  customs: 'amber',
  arrived: 'green',
  delivered: 'green',
  cancelled: 'red',
}
export const importFlow = ['requested', 'ordered', 'shipped', 'at_port', 'customs', 'arrived', 'delivered'] as const
