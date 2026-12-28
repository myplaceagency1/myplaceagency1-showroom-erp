-- 30: نوع بيع جديد. في ملف لوحده لأن Postgres ما بيسمحش باستخدام القيمة الجديدة في نفس العملية.
alter type public.sale_type add value if not exists 'installment';
