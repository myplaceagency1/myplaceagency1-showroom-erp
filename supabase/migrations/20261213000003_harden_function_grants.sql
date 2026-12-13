-- =====================================================================
-- تقفيل صلاحيات الدوال (حسب فحص الأمان في Supabase)
-- =====================================================================

-- الزوار غير المسجلين ما يقدروش ينادوا أي دالة
revoke execute on all functions in schema public from anon, public;
alter default privileges in schema public revoke execute on functions from anon, public;

-- دوال التريجر الداخلية مش للنداء من الواجهة
revoke execute on function app_audit()                 from authenticated;
revoke execute on function app_check_entry_balanced()  from authenticated;
revoke execute on function app_check_reservation()     from authenticated;
revoke execute on function app_log_car_status()        from authenticated;
revoke execute on function app_on_new_user()           from authenticated;
revoke execute on function app_sync_reservation()      from authenticated;
revoke execute on function app_lock_posted()           from authenticated;
revoke execute on function app_block_change()          from authenticated;
revoke execute on function app_guard_car_status()      from authenticated;

-- مسار البحث ثابت
alter function app_guard_car_status() set search_path = public;
alter function app_block_change()     set search_path = public;
alter function app_lock_posted()      set search_path = public;
