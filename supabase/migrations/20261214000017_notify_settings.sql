-- إعدادات الملخص اليومي للتنبيهات (إيميل / واتساب) لكل معرض
create table if not exists notify_settings (
  tenant_id        uuid primary key references tenants(id) on delete cascade,
  daily_digest     boolean not null default false,
  emails           text[] not null default '{}',
  whatsapp_numbers text[] not null default '{}',
  wa_template      text,
  wa_template_lang text not null default 'ar',
  last_sent_at     timestamptz,
  updated_at       timestamptz not null default now()
);

alter table notify_settings enable row level security;

create policy notify_settings_read on notify_settings for select
  using (app_can(tenant_id, 'settings', 'view') or app_can(tenant_id, 'settings', 'edit'));
create policy notify_settings_insert on notify_settings for insert
  with check (app_can(tenant_id, 'settings', 'edit'));
create policy notify_settings_update on notify_settings for update
  using (app_can(tenant_id, 'settings', 'edit')) with check (app_can(tenant_id, 'settings', 'edit'));
