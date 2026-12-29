import type { Action, Module } from './context'
import { translate, type Lang } from './i18n-shared'

/**
 * دليل التدريب جوه السيستم. شغال من غير أي خدمة برّه ومن غير تكلفة.
 * أي اسم زرار أو خانة بيتكتب بين «» بنصه العربي من الشاشة، والإنجليزي بيتترجم من القاموس لوحده.
 * tests/training.test.ts بيفشل لو زرار اتغير اسمه في الشاشة والدليل لسه بالاسم القديم.
 */
export type Text = [ar: string, en: string]
export type Lesson = {
  id: string
  group: string
  title: Text
  href: string
  /** الصلاحية المطلوبة. من غيرها الدرس بيظهر إنه محتاج إذن */
  need?: [Module, Action]
  /** كلام الناس بالعامية اللي ممكن يسألوا بيه */
  words: string
  steps: Text[]
  tip?: Text
}

export const LESSON_GROUPS: Record<string, Text> = {
  start: ['البداية', 'Getting started'],
  cars: ['السيارات', 'Cars'],
  sales: ['البيع والأقساط', 'Sales and installments'],
  clients: ['العملاء والمواعيد', 'Customers and appointments'],
  money: ['الفلوس والحسابات', 'Money and accounting'],
  admin: ['الفريق والإدارة', 'Team and administration'],
}

export const LESSONS: Lesson[] = [
  {
    id: 'account', group: 'start', href: '/account', words: 'باسورد كلمة سر اغير حسابي تامين كود خطوتين password two step security',
    title: ['تأمين حسابك وتغيير كلمة السر', 'Secure your account and change your password'],
    steps: [
      ['افتح «حسابي».', 'Open «حسابي».'],
      ['من «تغيير كلمة السر» اختار كلمة سر خاصة بيك، 8 حروف على الأقل.', 'Under «تغيير كلمة السر» choose your own password, at least 8 characters.'],
      ['للحماية الزيادة اضغط «تشغيل الدخول بخطوتين»، وامشي مع التعليمات من تطبيق المصادقة على موبايلك.', 'For extra protection press «تشغيل الدخول بخطوتين» and follow the steps with an authenticator app on your phone.'],
    ],
  },
  {
    id: 'team-day', group: 'start', href: '/attendance', words: 'حضور انصراف بصمة شيفت دوام check in out attendance',
    title: ['تسجيل الحضور والانصراف', 'Check in and check out'],
    steps: [
      ['أول ما توصل افتح «الحضور والانصراف» واضغط «تسجيل حضور».', 'When you arrive, open «الحضور والانصراف» and press «تسجيل حضور».'],
      ['قبل ما تمشي ارجع لنفس الصفحة واضغط «تسجيل انصراف».', 'Before you leave, return to the same page and press «تسجيل انصراف».'],
    ],
  },
  {
    id: 'leave', group: 'start', href: '/leave', words: 'اجازة اجازه عارضة مرضي غياب استئذان vacation day off leave',
    title: ['طلب إجازة', 'Request leave'],
    steps: [
      ['افتح «الإجازات»، وفي «طلب إجازة» اختار «النوع».', 'Open «الإجازات», and under «طلب إجازة» choose «النوع».'],
      ['حدد «من» و«لحد»، واكتب «السبب».', 'Set «من» and «لحد», and write «السبب».'],
      ['اضغط «إرسال». رد المدير هيظهر في جدول «الطلبات».', 'Press «إرسال». The manager\'s answer appears in the «الطلبات» table.'],
    ],
  },
  {
    id: 'tasks', group: 'start', href: '/tasks', words: 'مهمة مهام تاسك تكليف شغل task todo assign',
    title: ['إضافة مهمة لنفسك أو لزميلك', 'Add a task for yourself or a colleague'],
    steps: [
      ['افتح «المهام»، وفي «مهمة جديدة» اكتب «المهمة».', 'Open «المهام», and under «مهمة جديدة» fill in «المهمة».'],
      ['اختار «المسؤول» و«الميعاد»، واضغط «إضافة».', 'Choose «المسؤول» and «الميعاد», then press «إضافة».'],
    ],
  },
  {
    id: 'car-add', group: 'cars', href: '/cars/new', need: ['cars', 'create'], words: 'اضيف ادخل اسجل عربية عربيه سيارة جديدة مخزون شاسيه اشتريت شراء add new car buy purchase stock',
    title: ['تسجيل عربية جديدة في المخزون', 'Add a new car to stock'],
    steps: [
      ['من «مخزون السيارات» اضغط «عربية جديدة».', 'From «مخزون السيارات» press «عربية جديدة».'],
      ['في «بيانات العربية» اكتب «الماركة» و«الموديل» و«رقم الشاسيه».', 'Under «بيانات العربية» fill in «الماركة», «الموديل» and «رقم الشاسيه».'],
      ['اكتب «السعر المطلوب» و«أقل سعر». أقل سعر للبائعين، مش للعميل.', 'Enter «السعر المطلوب» and «أقل سعر». The minimum price is for sales staff, not the customer.'],
      ['في «الملكية» اختار «ملك المعرض» لو اشتريتها، أو «أمانة» لو صاحبها سايبها للبيع.', 'Under «الملكية» choose «ملك المعرض» if you bought it, or «أمانة» if the owner left it with you to sell.'],
      ['ضيف «صور العربية»، واضغط «حفظ العربية».', 'Add «صور العربية» and press «حفظ العربية».'],
    ],
    tip: ['العربية المشتراة بتبقى متاحة للبيع بعد ما الشراء يترحّل.', 'A purchased car becomes available for sale after its purchase is posted.'],
  },
  {
    id: 'car-purchase', group: 'cars', href: '/cars', need: ['purchases', 'create'], words: 'شراء اسجل شراء مسودة العربية مش متاحة مش ظاهرة في البيع ترحيل الشراء purchase draft not available',
    title: ['تسجيل شراء عربية متسجلة', 'Record the purchase of a car already entered'],
    steps: [
      ['افتح «مخزون السيارات» وادخل على العربية.', 'Open «مخزون السيارات» and open the car.'],
      ['في «شراء العربية» حدد «البائع» و«السعر» و«التاريخ».', 'Under «شراء العربية» set «البائع», «السعر» and «التاريخ».'],
      ['اضغط «تسجيل الشراء». لو اتسجل مسودة، المحاسب بيضغط «ترحيل الشراء».', 'Press «تسجيل الشراء». If it is saved as a draft, the accountant presses «ترحيل الشراء».'],
    ],
  },
  {
    id: 'car-expense', group: 'cars', href: '/cars', need: ['expenses', 'create'], words: 'مصروف مصاريف صيانة تصليح سمكرة دهان تكلفة العربية نقل غسيل expense repair maintenance cost',
    title: ['إضافة مصاريف على عربية', 'Add an expense to a car'],
    steps: [
      ['افتح «مخزون السيارات» وادخل على العربية.', 'Open «مخزون السيارات» and open the car.'],
      ['انزل لـ «مصاريف العربية»، واختار «البند» واكتب «المبلغ».', 'Scroll to «مصاريف العربية», choose «البند» and enter «المبلغ».'],
      ['حدد «اتدفع من خزنة» أو «على حساب مورد»، واضغط «إضافة المصروف».', 'Choose «اتدفع من خزنة» or «على حساب مورد», then press «إضافة المصروف».'],
    ],
    tip: ['المصروف بيدخل في تكلفة العربية بعد ترحيله، فيبان في ربحها.', 'Once posted, the expense becomes part of the car\'s cost and shows in its profit.'],
  },
  {
    id: 'car-files', group: 'cars', href: '/cars', need: ['cars', 'edit'], words: 'صور صورة ارفع ورق رخصة توكيل مستندات اوراق photos upload documents license',
    title: ['رفع صور العربية وورقها', 'Upload car photos and documents'],
    steps: [
      ['افتح «مخزون السيارات» وادخل على العربية.', 'Open «مخزون السيارات» and open the car.'],
      ['في «الصور والأوراق» اضغط «+ رفع صور»، واختار الغلاف من «خليها الغلاف».', 'Under «الصور والأوراق» press «+ رفع صور», and pick the cover with «خليها الغلاف».'],
      ['للورق حدد «نوع الورقة» واضغط «+ رفع ورقة».', 'For documents set «نوع الورقة» and press «+ رفع ورقة».'],
      ['تابع الرخصة ونقل الملكية من «متابعة الورق»، واكتب «الميعاد» علشان تعرف المتأخر.', 'Follow the license and ownership transfer under «متابعة الورق», with «الميعاد» so you can see what is late.'],
    ],
  },
  {
    id: 'consignment', group: 'cars', href: '/cars/consignment', need: ['cars', 'view'], words: 'امانة امانات عربية مش بتاعتنا صاحبها برسم البيع راكدة consignment owner',
    title: ['متابعة عربيات الأمانة', 'Follow consignment cars'],
    steps: [
      ['افتح «مخزون الأمانات». هتلاقي «حق صاحبها» و«هامش المعرض» وعدد الأيام لكل عربية.', 'Open «مخزون الأمانات». Each car shows «حق صاحبها», «هامش المعرض» and its days in stock.'],
      ['راجع «أكتر من 60 يوم» وكلّم أصحابها.', 'Check «أكتر من 60 يوم» and call those owners.'],
      ['لو صاحبها هياخدها، اضغط «رجّعها لصاحبها».', 'If the owner takes it back, press «رجّعها لصاحبها».'],
    ],
  },
  {
    id: 'purchases', group: 'cars', href: '/purchases', need: ['purchases', 'view'], words: 'مشتريات اشترينا كام عربية المتبقي للبائع سداد ثمن purchases list owed seller',
    title: ['متابعة المشتريات والمتبقي للبائعين', 'Follow purchases and what you owe sellers'],
    steps: [
      ['افتح «مشتريات السيارات» وحدد الفترة.', 'Open «مشتريات السيارات» and set the period.'],
      ['راجع «المتبقي للبائع»، واضغط «دفع له» علشان تسدد.', 'Check «المتبقي للبائع», and press «دفع له» to pay.'],
      ['لو فيه «مشتريات مستنية ترحيل»، خلي المحاسب يعتمدها علشان العربية تبقى متاحة.', 'If there are «مشتريات مستنية ترحيل», have the accountant post them so the cars become available.'],
    ],
  },
  {
    id: 'inspect', group: 'cars', href: '/prep', need: ['cars', 'edit'], words: 'فحص افحص تجهيز كشف عيوب دهان موتور كاوتش مهمة تجهيز inspection inspect prep recon checklist',
    title: ['فحص العربية وتجهيزها', 'Inspect and prepare a car'],
    steps: [
      ['من «الفحص والتجهيز» دوّر على «لسه ما اتفحصتش» واضغط «افتح الفحص».', 'In «الفحص والتجهيز» look for «لسه ما اتفحصتش» and press «افتح الفحص».'],
      ['في «فحص جديد» حدد حالة كل بند، واكتب ملاحظة على اللي محتاج شغل، واضغط «حفظ الفحص».', 'Under «فحص جديد» set the state of each item, note what needs work, and press «حفظ الفحص».'],
      ['لكل شغل مطلوب اكتب «المطلوب عمله» و«المسؤول» و«الميعاد»، واضغط «إضافة مهمة تجهيز».', 'For each job fill in «المطلوب عمله», «المسؤول» and «الميعاد», then press «إضافة مهمة تجهيز».'],
    ],
    tip: ['التكلفة الفعلية سجلها من مصاريف العربية، علشان تدخل في ربحها.', 'Record the real cost under the car\'s expenses, so it counts in its profit.'],
  },
  {
    id: 'transfer', group: 'cars', href: '/transfers', need: ['cars', 'edit'], words: 'نقل انقل عربية فرع تاني فروع ارسال استلام transfer move branch',
    title: ['نقل عربية لفرع تاني', 'Move a car to another branch'],
    steps: [
      ['افتح «النقل بين الفروع»، وفي «إذن نقل جديد» اختار «العربية» و«تتنقل لفرع».', 'Open «النقل بين الفروع», and under «إذن نقل جديد» choose «العربية» and «تتنقل لفرع».'],
      ['اضغط «إرسال العربية». هتظهر في «عربيات في الطريق».', 'Press «إرسال العربية». It appears under «عربيات في الطريق».'],
      ['لما توصل، الفرع المستلم يضغط «تأكيد الوصول».', 'When it arrives, the receiving branch presses «تأكيد الوصول».'],
    ],
  },
  {
    id: 'stale', group: 'cars', href: '/cars?stale=1', need: ['cars', 'view'], words: 'راكدة راكد مش بتتباع واقفة قديمة في المخزون بقالها كتير stale aging old stock slow',
    title: ['العربيات الراكدة في المخزون', 'Find slow-moving cars'],
    steps: [
      ['افتح «مخزون السيارات». عمود «بقالها» فيه عدد الأيام، والأحمر معدّي 60 يوم.', 'Open «مخزون السيارات». The «بقالها» column shows days in stock; red means over 60 days.'],
      ['ادخل على العربية وراجع «السعر المطلوب» والصور، أو انقلها من «نقل لفرع تاني».', 'Open the car and review «السعر المطلوب» and photos, or move it with «نقل لفرع تاني».'],
    ],
  },
  {
    id: 'delivery', group: 'sales', href: '/deliveries', need: ['sales', 'create'], words: 'تسليم اسلم العربية للعميل محضر استلام مفاتيح عداد delivery handover keys',
    title: ['تسليم العربية للعميل', 'Hand the car over to the customer'],
    steps: [
      ['افتح «تسليم العربيات»، ومن «مستنية التسليم» اضغط «سجل التسليم».', 'Open «تسليم العربيات», and under «مستنية التسليم» press «سجل التسليم».'],
      ['اكتب «العداد وقت التسليم» و«عدد المفاتيح» و«اسم المستلم»، وعلّم على «اتسلم مع العربية».', 'Enter «العداد وقت التسليم», «عدد المفاتيح» and «اسم المستلم», and tick «اتسلم مع العربية».'],
      ['اضغط «حفظ محضر التسليم»، واطبعه وخلي العميل يوقّع.', 'Press «حفظ محضر التسليم», print it, and have the customer sign.'],
    ],
  },
  {
    id: 'reserve', group: 'sales', href: '/cars', need: ['reservations', 'create'], words: 'احجز حجز عربون ديبوزت العميل دفع مقدم حجز reserve deposit booking',
    title: ['حجز عربية بعربون', 'Reserve a car with a deposit'],
    steps: [
      ['افتح «مخزون السيارات» وادخل على العربية.', 'Open «مخزون السيارات» and open the car.'],
      ['في «حجز بعربون» اختار «العميل» واكتب «العربون».', 'Under «حجز بعربون» choose «العميل» and enter «العربون».'],
      ['حدد «الحجز لحد» واضغط «حجز العربية».', 'Set «الحجز لحد» and press «حجز العربية».'],
      ['اطبع للعميل من «طباعة إيصال العربون».', 'Print the customer\'s copy with «طباعة إيصال العربون».'],
    ],
    tip: ['وقت البيع العربون بيتخصم من حساب العميل لوحده، فما تكتبوش تاني في المبلغ المحصل.', 'At sale time the deposit is deducted from the customer automatically, so do not enter it again as collected.'],
  },
  {
    id: 'sale', group: 'sales', href: '/sales/new', need: ['sales', 'create'], words: 'ابيع بيع بيعة فاتورة كاش تمويل بنك عقد اجل sell sale invoice cash finance contract',
    title: ['بيع عربية وعمل الفاتورة', 'Sell a car and create the invoice'],
    steps: [
      ['من «فواتير المبيعات» اضغط «+ فاتورة بيع جديدة».', 'From «فواتير المبيعات» press «+ فاتورة بيع جديدة».'],
      ['اختار «العربية» و«العميل»، واكتب «سعر البيع».', 'Choose «العربية» and «العميل», and enter «سعر البيع».'],
      ['في «طريقة البيع» اختار «كاش» أو «تمويل بنك أو تطبيق» أو «تقسيط من المعرض» أو «آجل».', 'Under «طريقة البيع» choose «كاش», «تمويل بنك أو تطبيق», «تقسيط من المعرض» or «آجل».'],
      ['لو تمويل، اختار البنك أو الشركة من «جهة التمويل»، واكتب «المبلغ الممول».', 'If financed, pick the bank or company under «جهة التمويل» and enter «المبلغ الممول».'],
      ['اكتب «المبلغ المحصل دلوقتي» و«في خزنة».', 'Enter «المبلغ المحصل دلوقتي» and «في خزنة».'],
      ['اضغط «تسجيل البيع». لو مش معاك صلاحية الترحيل، البيع بيتسجل مسودة والمحاسب يرحّله.', 'Press «تسجيل البيع». Without posting permission it is saved as a draft for the accountant to post.'],
      ['من صفحة البيع اطبع «عقد البيع» و«طباعة الفاتورة».', 'From the sale page print «عقد البيع» and «طباعة الفاتورة».'],
    ],
  },
  {
    id: 'trade-in', group: 'sales', href: '/sales/new', need: ['sales', 'create'], words: 'بدل استبدال العميل بيبدل عربيته القديمة trade in exchange',
    title: ['بيع بالبدل', 'Sell with a trade-in'],
    steps: [
      ['ابدأ «+ فاتورة بيع جديدة» واملأ العربية والعميل والسعر.', 'Start «+ فاتورة بيع جديدة» and fill in the car, customer and price.'],
      ['في «البدل (لو العميل بيدّي عربيته)» اكتب بيانات عربية العميل و«قيمة البدل».', 'Under «البدل (لو العميل بيدّي عربيته)» enter the customer\'s car and «قيمة البدل».'],
      ['اضغط «تسجيل البيع». القيمة بتتخصم من المطلوب، وعربية البدل بتدخل المخزون لما البيع يترحّل.', 'Press «تسجيل البيع». The value is deducted, and the trade-in enters stock when the sale is posted.'],
    ],
  },
  {
    id: 'installment-sale', group: 'sales', href: '/sales/new?type=installment', need: ['sales', 'create'], words: 'تقسيط قسط اقساط من المعرض مقدم فايدة ضامن installment plan down payment guarantor',
    title: ['بيع بالتقسيط من المعرض', 'Sell on showroom installments'],
    steps: [
      ['من «أقساط العملاء» اضغط «بيع بالتقسيط»، واختار العربية والعميل والسعر.', 'From «أقساط العملاء» press «بيع بالتقسيط», then choose the car, customer and price.'],
      ['اختار «طريقة حساب الزيادة»: «نسبة سنوية ثابتة» أو «سعر تقسيط متفق عليه».', 'Choose «طريقة حساب الزيادة»: «نسبة سنوية ثابتة» or «سعر تقسيط متفق عليه».'],
      ['اكتب «المقدم» و«عدد الأقساط» و«ميعاد أول قسط».', 'Enter «المقدم», «عدد الأقساط» and «ميعاد أول قسط».'],
      ['راجع الجدول وعدّل أي ميعاد أو مبلغ، وضيف «الضامن (اختياري)».', 'Review the schedule, change any date or amount, and add «الضامن (اختياري)».'],
      ['اضغط «تسجيل البيع»، واطبع «عقد البيع» وفيه جدول الأقساط.', 'Press «تسجيل البيع», then print «عقد البيع», which includes the schedule.'],
    ],
  },
  {
    id: 'installment-collect', group: 'sales', href: '/installments', need: ['payments', 'create'], words: 'احصل تحصيل قسط متاخر عميل دفع القسط سداد مبكر جدولة collect installment late overdue reschedule',
    title: ['تحصيل قسط ومتابعة المتأخر', 'Collect an installment and follow late ones'],
    steps: [
      ['افتح «أقساط العملاء» وابدأ بـ «متأخر» وبعده «مستحق النهارده».', 'Open «أقساط العملاء» and start with «متأخر», then «مستحق النهارده».'],
      ['اضغط «تحصيل» جنب القسط، وراجع المبلغ والخزنة واحفظ.', 'Press «تحصيل» beside the installment, check the amount and cash box, and save.'],
      ['لو العميل محتاج مواعيد جديدة أو هيسدد بدري، افتح البيع واستخدم «إعادة جدولة المتبقي» أو «سداد مبكر بخصم».', 'For new dates or early payoff, open the sale and use «إعادة جدولة المتبقي» or «سداد مبكر بخصم».'],
    ],
    tip: ['أي مبلغ مرحّل بيتخصم من أقدم قسط الأول.', 'Any posted amount is applied to the oldest installment first.'],
  },
  {
    id: 'lead-add', group: 'clients', href: '/crm/new', need: ['crm', 'create'], words: 'عميل محتمل ليد جديد زبون سال اتصل اضيف اسجل عميل lead customer inquiry add',
    title: ['تسجيل عميل محتمل', 'Add a new lead'],
    steps: [
      ['من «العملاء المحتملين» اضغط «عميل محتمل جديد».', 'From «العملاء المحتملين» press «عميل محتمل جديد».'],
      ['اكتب «الاسم» و«التليفون» و«جه منين».', 'Fill in «الاسم», «التليفون» and «جه منين».'],
      ['سجل «عايز إيه» و«الميزانية»، وحدد «أول متابعة» علشان ما يتنسيش.', 'Record «عايز إيه» and «الميزانية», and set «أول متابعة» so nobody forgets.'],
      ['اضغط «حفظ». لو الرقم متسجل قبل كده السيستم هينبهك.', 'Press «حفظ». The system warns you if the number already exists.'],
    ],
  },
  {
    id: 'lead-follow', group: 'clients', href: '/crm/followups', need: ['crm', 'edit'], words: 'متابعة اتابع مكالمة عميل كلمته نقل مرحلة ما اشتراش follow up call lost stage',
    title: ['متابعة العميل لحد ما يشتري', 'Follow a lead until they buy'],
    steps: [
      ['ابدأ يومك من «المتابعات»، واتصل أو ابعت «واتساب» من نفس الصفحة.', 'Start your day in «المتابعات», and call or send «واتساب» from that page.'],
      ['افتح العميل، وفي «تسجيل متابعة» اكتب «حصل إيه» و«المتابعة الجاية».', 'Open the lead, and under «تسجيل متابعة» write «حصل إيه» and «المتابعة الجاية».'],
      ['اضغط «حفظ المتابعة»، وغيّر «المرحلة» لو العميل اتقدم.', 'Press «حفظ المتابعة», and change «المرحلة» if they moved forward.'],
      ['لو هيشتري اضغط «تسجيله كعميل» وبعدها «بيعله العربية». لو لأ، اكتب «لو ما اشتراش: السبب».', 'If they are buying press «تسجيله كعميل», then «بيعله العربية». If not, fill in «لو ما اشتراش: السبب».'],
    ],
  },
  {
    id: 'car-request', group: 'clients', href: '/crm/requests', need: ['crm', 'edit'], words: 'عميل طالب عربية مش موجودة مش عندنا طلب request wanted not in stock',
    title: ['عميل عايز عربية مش موجودة', 'A customer wants a car you do not have'],
    steps: [
      ['افتح ملف العميل من «العملاء المحتملين».', 'Open the customer from «العملاء المحتملين».'],
      ['في «طلبات عربيات مش موجودة» اكتب «الماركة» و«الموديل» و«أقصى ميزانية»، واضغط «إضافة طلب».', 'Under «طلبات عربيات مش موجودة» enter «الماركة», «الموديل» and «أقصى ميزانية», then press «إضافة طلب».'],
      ['أول ما تدخل عربية مناسبة، هتظهر في صفحة «طلبات العربيات» تحت «عربيات مطابقة».', 'When a suitable car arrives it appears in «طلبات العربيات» under «عربيات مطابقة».'],
    ],
  },
  {
    id: 'appointment', group: 'clients', href: '/calendar/new', need: ['calendar', 'create'], words: 'ميعاد موعد معاينة تجربة قيادة تسليم تقويم احجز معاد appointment test drive viewing delivery calendar',
    title: ['حجز ميعاد معاينة أو تجربة قيادة', 'Book a viewing or test drive'],
    steps: [
      ['من «التقويم والمواعيد» اضغط «+ ميعاد جديد».', 'From «التقويم والمواعيد» press «+ ميعاد جديد».'],
      ['اختار «نوع الميعاد» و«اليوم» و«الساعة».', 'Choose «نوع الميعاد», «اليوم» and «الساعة».'],
      ['اربطه بـ «العميل المحتمل» و«العربية» و«المسؤول»، واحفظ.', 'Link «العميل المحتمل», «العربية» and «المسؤول», then save.'],
    ],
  },
  {
    id: 'party', group: 'clients', href: '/parties', need: ['parties', 'view'], words: 'كشف حساب عميل مورد معرض تاني عليه كام لينا كام مديونية رصيد طرف statement supplier balance owes debt',
    title: ['كشف حساب عميل أو مورد أو معرض', 'Statement for a customer, supplier or showroom'],
    steps: [
      ['افتح «حسابات العملاء والموردين» ودوّر بالاسم.', 'Open «حسابات العملاء والموردين» and search by name.'],
      ['بص على «لينا عنده» و«علينا له» و«الصافي».', 'Look at «لينا عنده», «علينا له» and «الصافي».'],
      ['ادخل على الاسم علشان تشوف «كشف الحساب» بكل حركة، أو تضيف «تحصيل منه» و«دفع له».', 'Open the name to see «كشف الحساب» with every movement, or use «تحصيل منه» and «دفع له».'],
    ],
  },
  {
    id: 'collect', group: 'money', href: '/payments/new', need: ['payments', 'create'], words: 'قبض استلم فلوس استلمت من عميل ايصال سند قبض receive collect money receipt',
    title: ['قبض فلوس من عميل', 'Receive money from a customer'],
    steps: [
      ['من «سندات القبض والصرف» اضغط «قبض».', 'From «سندات القبض والصرف» press «قبض».'],
      ['حدد «استلمنا من» و«المبلغ» و«في خزنة».', 'Set «استلمنا من», «المبلغ» and «في خزنة».'],
      ['اضغط «حفظ» أو «تسجيل التحصيل». ممكن يستنى تأكيد المدير أو المحاسب.', 'Press «حفظ» or «تسجيل التحصيل». It may wait for a manager or accountant to confirm.'],
      ['اطبع «إيصال» للعميل من جدول السندات.', 'Print the customer\'s «إيصال» from the vouchers table.'],
    ],
  },
  {
    id: 'expense', group: 'money', href: '/payments', need: ['payments', 'create'], words: 'صرف مصروف ادفع ايجار كهربا كهرباء اعلانات مصاريف عامة pay expense rent electricity',
    title: ['تسجيل مصروف عام زي الإيجار', 'Record a general expense such as rent'],
    steps: [
      ['من «سندات القبض والصرف» اضغط «طلب صرف مصروف عام».', 'From «سندات القبض والصرف» press «طلب صرف مصروف عام».'],
      ['اختار «بند المصروف»، واكتب «المبلغ» و«من خزنة» و«البيان».', 'Choose «بند المصروف», and fill in «المبلغ», «من خزنة» and «البيان».'],
      ['احفظ أو اضغط «إرسال طلب الصرف». الفلوس ما بتتخصمش غير بعد الاعتماد.', 'Save, or press «إرسال طلب الصرف». Money is deducted only after approval.'],
    ],
    tip: ['مصاريف عربية معينة تتسجل من صفحة العربية، علشان تدخل في تكلفتها.', 'Expenses for a specific car belong on the car page, so they count in its cost.'],
  },
  {
    id: 'approve', group: 'money', href: '/approvals', need: ['payments', 'post'], words: 'اعتماد موافقة اوافق ارفض ترحيل مسودة مستني approve reject post pending',
    title: ['مراجعة المستندات واعتمادها', 'Review and approve documents'],
    steps: [
      ['افتح «اعتماد المستندات» مرة الصبح ومرة قبل القفل.', 'Open «اعتماد المستندات» in the morning and again before closing.'],
      ['راجع المبلغ والخزنة ومين سجله، واتأكد إن الفلوس وصلت فعلًا.', 'Check the amount, cash box and who recorded it, and make sure the money really arrived.'],
      ['اضغط «تأكيد الاستلام» أو «اعتماد الصرف»، أو اكتب «سبب الرفض» واضغط «رفض».', 'Press «تأكيد الاستلام» or «اعتماد الصرف», or enter «سبب الرفض» and press «رفض».'],
    ],
    tip: ['بعد الترحيل المستند ما بيتعدلش، والتصحيح بيكون بقيد عكسي.', 'A posted document cannot be edited; corrections are made with a reversing entry.'],
  },
  {
    id: 'cheque', group: 'money', href: '/cheques', need: ['payments', 'post'], words: 'شيك شيكات بنك استحقاق ارتد رجع cheque check bounced due',
    title: ['تسجيل شيك ومتابعته', 'Record and follow a cheque'],
    steps: [
      ['افتح «الشيكات»، وفي «تسجيل شيك» اختار «شيك لينا (استلمناه)» أو «شيك علينا (أصدرناه)».', 'Open «الشيكات», and under «تسجيل شيك» choose «شيك لينا (استلمناه)» or «شيك علينا (أصدرناه)».'],
      ['اكتب «الطرف» و«رقم الشيك» و«المبلغ» و«تاريخ الاستحقاق»، واضغط «تسجيل الشيك».', 'Enter «الطرف», «رقم الشيك», «المبلغ» and «تاريخ الاستحقاق», then press «تسجيل الشيك».'],
      ['تابع اللي قرب من «لينا مستحقة الأسبوع ده»، وحدّث حالته لما يتحصّل أو يرجع.', 'Watch «لينا مستحقة الأسبوع ده», and update the cheque when it clears or bounces.'],
    ],
  },
  {
    id: 'cash', group: 'money', href: '/cash-boxes', need: ['cash_boxes', 'view'], words: 'خزنة خزينة رصيد بنك تحويل كام في الخزنة cash box balance transfer bank',
    title: ['أرصدة الخزن والتحويل بينها', 'Cash box balances and transfers'],
    steps: [
      ['افتح «الخزائن والحسابات البنكية» وشوف «إجمالي النقدية» و«الأرصدة».', 'Open «الخزائن والحسابات البنكية» and see «إجمالي النقدية» and «الأرصدة».'],
      ['للتحويل استخدم «تحويل بين خزنتين»: «من» و«إلى» و«المبلغ».', 'To move money use «تحويل بين خزنتين»: «من», «إلى» and «المبلغ».'],
    ],
  },
  {
    id: 'custody', group: 'money', href: '/finance', need: ['payments', 'create'], words: 'عهدة سلفة شريك راس مال مسحوبات موظف custody advance partner capital withdrawal',
    title: ['العهد والسلف وفلوس الشركاء', 'Custody, advances and partner money'],
    steps: [
      ['افتح «رأس المال والعهد والسلف» وروح لـ «حركة جديدة».', 'Open «رأس المال والعهد والسلف» and go to «حركة جديدة».'],
      ['اختار النوع، زي «صرف عهدة لموظف» أو «سلفة لموظف» أو «مسحوبات شريك».', 'Choose a type, such as «صرف عهدة لموظف», «سلفة لموظف» or «مسحوبات شريك».'],
      ['لما الموظف يجيب الفواتير سجل «تسوية عهدة بفواتير مصروف»، والباقي «رد باقي العهدة».', 'When the employee brings receipts record «تسوية عهدة بفواتير مصروف», and the rest as «رد باقي العهدة».'],
    ],
  },
  {
    id: 'settlement', group: 'money', href: '/settlements', need: ['settlements', 'post'], words: 'مقاصة معرض تاني لينا وعلينا نقفل حساب settlement offset other showroom',
    title: ['مقاصة مع معرض تاني', 'Settle with another showroom'],
    steps: [
      ['افتح «المقاصات». لازم يكون ليك عند الطرف وعليك له في نفس الوقت.', 'Open «المقاصات». You must owe the party and be owed by them at the same time.'],
      ['في «مقاصة جديدة» اختار «الطرف» و«المبلغ»، واضغط «ترحيل المقاصة».', 'Under «مقاصة جديدة» choose «الطرف» and «المبلغ», then press «ترحيل المقاصة».'],
    ],
  },
  {
    id: 'reports', group: 'money', href: '/reports', need: ['reports', 'view'], words: 'تقرير تقارير ربح خسارة كسبنا كام ارباح مبيعات الشهر report profit loss income',
    title: ['تعرف كسبت كام', 'See how much you earned'],
    steps: [
      ['افتح «القوائم المالية والتقارير» وحدد الفترة.', 'Open «القوائم المالية والتقارير» and set the period.'],
      ['«قائمة الدخل» فيها صافي الربح، و«ربحية العربيات المباعة» فيها ربح كل عربية لوحدها.', '«قائمة الدخل» shows net profit, and «ربحية العربيات المباعة» shows the profit of each car.'],
      ['راجع «مديونيات لينا» و«مديونيات علينا» قبل أي قرار صرف.', 'Check «مديونيات لينا» and «مديونيات علينا» before any spending decision.'],
    ],
  },
  {
    id: 'opening', group: 'money', href: '/accounting/import', need: ['accounting', 'create'], words: 'ارصدة افتتاحية اكسيل قيد يدوي انقل حساباتي القديمة opening balances excel journal entry import',
    title: ['إدخال الأرصدة الافتتاحية من إكسيل', 'Load opening balances from Excel'],
    steps: [
      ['افتح «قيد يدوي ورفع من إكسيل» واضغط «تحميل نموذج الشيت».', 'Open «قيد يدوي ورفع من إكسيل» and press «تحميل نموذج الشيت».'],
      ['املأ النموذج، وارفعه من «رفع شيت إكسيل»، وعلّم على «دي أرصدة افتتاحية».', 'Fill in the template, upload it with «رفع شيت إكسيل», and tick «دي أرصدة افتتاحية».'],
      ['راجع إن كل قيد «متزن ✓»، واضغط «ترحيل القيود السليمة».', 'Check that every entry is «متزن ✓», then press «ترحيل القيود السليمة».'],
    ],
  },
  {
    id: 'employee', group: 'admin', href: '/users', need: ['users', 'edit'], words: 'موظف جديد حساب يوزر اضيف بياع محاسب صلاحيات دور employee user add role permission',
    title: ['إضافة موظف وتحديد صلاحياته', 'Add an employee and set permissions'],
    steps: [
      ['افتح «الموظفين والصلاحيات»، وفي «حساب موظف جديد» اكتب «الاسم» و«الإيميل».', 'Open «الموظفين والصلاحيات», and under «حساب موظف جديد» enter «الاسم» and «الإيميل».'],
      ['اكتب كلمة سر مؤقتة واختار «الدور» و«الفرع»، واضغط «إنشاء الحساب». الموظف هيغيّر كلمة السر أول ما يدخل.', 'Set a temporary password, choose «الدور» and «الفرع», then press «إنشاء الحساب». The employee must change the password at first login.'],
      ['لو الأدوار الجاهزة مش مناسبة، افتح «الأدوار والصلاحيات» واعمل «دور جديد».', 'If the ready roles do not fit, open «الأدوار والصلاحيات» and create «دور جديد».'],
    ],
    tip: ['موظف المبيعات بيشوف عملاءه بس، إلا لو فعّلت له يشوف عملاء الكل.', 'Sales staff see only their own leads unless you allow them to see everyone\'s.'],
  },
  {
    id: 'payroll', group: 'admin', href: '/payroll', need: ['payroll', 'create'], words: 'مرتب مرتبات رواتب عمولة عمولات قبض الموظفين خصم مكافاة salary payroll commission bonus',
    title: ['حساب المرتبات والعمولات', 'Run payroll and commissions'],
    steps: [
      ['افتح «الرواتب والعمولات»، وتحت «المرتب الأساسي والعمولة لكل موظف» سجل الأساسي و«نوع العمولة» و«القيمة».', 'Open «الرواتب والعمولات», and under «المرتب الأساسي والعمولة لكل موظف» set the base pay, «نوع العمولة» and «القيمة».'],
      ['اختار «الشهر» واضغط «حساب كشف الشهر». العمولة بتتحسب من المبيعات المرحّلة.', 'Choose «الشهر» and press «حساب كشف الشهر». Commission comes from posted sales.'],
      ['ضيف أي «مكافأة» أو «خصم»، وراجع الصافي، واضغط «اعتماد الكشف».', 'Add any «مكافأة» or «خصم», check the net pay, and press «اعتماد الكشف».'],
    ],
    tip: ['بعد الاعتماد الكشف ما بيتعدلش.', 'The sheet cannot be changed after approval.'],
  },
  {
    id: 'setup', group: 'admin', href: '/settings', need: ['settings', 'edit'], words: 'اعدادات اسم المعرض فرع جديد سجل تجاري بيانات تجهيز settings branch setup',
    title: ['تجهيز بيانات المعرض والفروع', 'Set up the showroom and branches'],
    steps: [
      ['افتح «إعدادات النظام»، وفي «بيانات المعرض» راجع «اسم المعرض» و«السجل التجاري» و«البطاقة الضريبية»، لأنها بتظهر في المطبوعات.', 'Open «إعدادات النظام», and under «بيانات المعرض» check «اسم المعرض», «السجل التجاري» and «البطاقة الضريبية», because they appear on printed documents.'],
      ['ضيف فروعك من «إضافة فرع».', 'Add your branches with «إضافة فرع».'],
      ['من «التنبيهات والملخص اليومي» شوف إعدادات ملخص الصبح.', 'See the morning summary options under «التنبيهات والملخص اليومي».'],
    ],
  },
]

/** كل أسماء الأزرار والخانات المذكورة بين «» */
export const labelsIn = (s: string) => [...s.matchAll(/«([^»]+)»/g)].map((m) => m[1])

/** النص بلغة المستخدم، متقسم: كلام عادي وأسماء من الشاشة */
export function pieces(text: Text, lang: Lang): { text: string; label: boolean }[] {
  return text[lang === 'ar' ? 0 : 1]
    .split(/«([^»]+)»/)
    .map((x, i) => ({ text: i % 2 ? translate(lang, x) : x, label: i % 2 === 1 }))
    .filter((x) => x.text)
}

/** توحيد الكتابة: الهمزات والتاء المربوطة والتشكيل، علشان السؤال يتفهم مهما اتكتب */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

const STOP = new Set(
  normalize('ازاي إزاي ايه إيه انا أنا عايز عاوز عايزه ممكن اعمل أعمل من في على ع عن مع لو هل فين ده دي هو هي يا طيب بتاع بتاعي اي كده how do i to a an the can my in of for is what where want make').split(' '),
)
const stem = (w: string) => {
  let x = w
  if (/^(وال|بال|لل)/.test(x) && x.length > 5) x = x.slice(x.startsWith('لل') ? 2 : 3)
  else if (x.startsWith('ال') && x.length > 4) x = x.slice(2)
  return x
}
const tokens = (s: string) => normalize(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w)).map(stem)

const INDEX = LESSONS.map((l) => ({
  lesson: l,
  title: tokens(l.title.join(' ')),
  words: tokens(l.words),
  body: tokens(l.steps.flat().join(' ')),
}))
/** الكلمة النادرة أهم: «عربية» موجودة في دروس كتير، و«إيجار» في درس واحد */
const weight = (w: string) => Math.log(1 + INDEX.length / (1 + INDEX.filter((x) => hit(x.title, w) || hit(x.words, w)).length)) / Math.log(1 + INDEX.length / 2)
const hit = (list: string[], w: string) => (list.includes(w) ? 1 : w.length > 3 && list.some((x) => x.length > 3 && (x.startsWith(w) || w.startsWith(x))) ? 0.6 : 0)

/** أقرب الدروس للسؤال، الأنسب الأول. فاضي لو مفيش حاجة قريبة */
export function findLessons(question: string, limit = 3): Lesson[] {
  const q = [...new Set(tokens(question))]
  const scored = INDEX.map(({ lesson, title, words, body }) => ({
    lesson,
    score: q.reduce((n, w) => n + weight(w) * (2 * hit(title, w) + 3 * hit(words, w) + 0.5 * hit(body, w)), 0),
  })).sort((a, b) => b.score - a.score)
  const best = scored[0]?.score ?? 0
  return best < 1 ? [] : scored.filter((x) => x.score >= Math.max(1, best * 0.5)).slice(0, limit).map((x) => x.lesson)
}
