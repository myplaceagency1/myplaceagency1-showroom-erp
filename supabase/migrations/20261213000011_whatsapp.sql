-- =====================================================================
-- وكيل واتساب: ربط رقم واتساب بيزنس (Meta Cloud API) بكل معرض، ومحادثات العملاء
-- =====================================================================

create table whatsapp_accounts (
  tenant_id          uuid primary key references tenants(id) on delete cascade,
  phone_number_id    text not null unique,
  display_phone      text,
  access_token       text not null,          -- سر: مايتقراش من الواجهة أبدًا
  app_secret         text,                   -- سر: للتحقق من توقيع رسائل ميتا
  verify_token       text not null,
  agent_enabled      boolean not null default true,
  agent_instructions text,
  updated_at         timestamptz not null default now()
);
alter table whatsapp_accounts enable row level security;
-- مفيش أي policy للمستخدمين: القراءة والحفظ عن طريق الدوال تحت بس، والويب هوك بيستخدم مفتاح الخدمة
revoke all on whatsapp_accounts from anon, authenticated;

create table wa_conversations (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references tenants(id) on delete cascade,
  wa_id           text not null,             -- رقم العميل على واتساب
  name            text,
  lead_id         uuid,
  agent_active    boolean not null default true,
  unread          int not null default 0,
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  unique (tenant_id, wa_id),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id) references leads(tenant_id, id) on delete set null (lead_id)
);
create index wa_conversations_recent_idx on wa_conversations (tenant_id, last_message_at desc);

create table wa_messages (
  id              bigint generated always as identity primary key,
  tenant_id       uuid not null,
  conversation_id uuid not null,
  direction       text not null check (direction in ('in','out')),
  sender          text not null check (sender in ('customer','agent','staff')),
  body            text not null,
  wa_message_id   text unique,
  staff_user_id   uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  foreign key (tenant_id, conversation_id) references wa_conversations(tenant_id, id) on delete cascade
);
create index wa_messages_conv_idx on wa_messages (conversation_id, created_at);

alter table wa_conversations enable row level security;
alter table wa_messages enable row level security;
create policy wa_conv_read on wa_conversations for select to authenticated using (app_can(tenant_id, 'crm', 'view'));
create policy wa_conv_update on wa_conversations for update to authenticated
  using (app_can(tenant_id, 'crm', 'edit')) with check (app_can(tenant_id, 'crm', 'edit'));
create policy wa_msg_read on wa_messages for select to authenticated using (app_can(tenant_id, 'crm', 'view'));

-- حالة الربط من غير الأسرار
create or replace function whatsapp_status(p_tenant uuid)
returns table (connected boolean, phone_number_id text, display_phone text, verify_token text,
               agent_enabled boolean, agent_instructions text, has_app_secret boolean)
language sql stable security definer set search_path = public as $$
  select true, w.phone_number_id, w.display_phone, w.verify_token, w.agent_enabled, w.agent_instructions, w.app_secret is not null
    from whatsapp_accounts w
   where w.tenant_id = p_tenant and app_can(p_tenant, 'settings', 'view');
$$;

-- حفظ إعدادات الربط. التوكن والسر بيتحدثوا بس لو اتبعتوا
create or replace function save_whatsapp_account(p_tenant uuid, p_phone_number_id text, p_display_phone text,
  p_access_token text, p_app_secret text, p_verify_token text, p_agent_enabled boolean, p_instructions text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not app_can(p_tenant, 'settings', 'edit') then raise exception 'مش مسموح لك بالعملية دي'; end if;
  if coalesce(trim(p_phone_number_id), '') = '' then raise exception 'اكتب Phone number ID'; end if;
  insert into whatsapp_accounts as w (tenant_id, phone_number_id, display_phone, access_token, app_secret, verify_token, agent_enabled, agent_instructions, updated_at)
  values (p_tenant, trim(p_phone_number_id), p_display_phone, coalesce(nullif(trim(p_access_token), ''), ''), nullif(trim(p_app_secret), ''),
          p_verify_token, p_agent_enabled, p_instructions, now())
  on conflict (tenant_id) do update set
    phone_number_id    = excluded.phone_number_id,
    display_phone      = excluded.display_phone,
    access_token       = coalesce(nullif(trim(p_access_token), ''), w.access_token),
    app_secret         = coalesce(nullif(trim(p_app_secret), ''), w.app_secret),
    verify_token       = excluded.verify_token,
    agent_enabled      = excluded.agent_enabled,
    agent_instructions = excluded.agent_instructions,
    updated_at         = now();
  if (select access_token from whatsapp_accounts where tenant_id = p_tenant) = '' then
    raise exception 'اكتب Access token';
  end if;
end $$;

create or replace function delete_whatsapp_account(p_tenant uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app_can(p_tenant, 'settings', 'edit') then raise exception 'مش مسموح لك بالعملية دي'; end if;
  delete from whatsapp_accounts where tenant_id = p_tenant;
end $$;

revoke execute on function whatsapp_status(uuid) from anon, public;
revoke execute on function save_whatsapp_account(uuid, text, text, text, text, text, boolean, text) from anon, public;
revoke execute on function delete_whatsapp_account(uuid) from anon, public;
grant execute on function whatsapp_status(uuid) to authenticated;
grant execute on function save_whatsapp_account(uuid, text, text, text, text, text, boolean, text) to authenticated;
grant execute on function delete_whatsapp_account(uuid) to authenticated;
