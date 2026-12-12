-- Registro oficial NERO: configurações por servidor e histórico permanente.
create table if not exists public.nero_registration_settings (
  guild_id text primary key references public.guild_settings(guild_id) on delete cascade,
  enabled boolean not null default false,
  log_channel_id text,
  approved_role_id text,
  rejected_role_id text,
  reviewer_role_ids jsonb not null default '[]'::jsonb,
  nickname_tag text not null default '',
  nickname_template text not null default '[{tag}] {name} | {id}',
  panel_channel_id text,
  panel_message_id text,
  banner_url text,
  panel_title text not null default 'Central de Registro',
  panel_description text not null default 'Realize seu registro oficial. Preencha os dados e envie a foto de comprovação.',
  updated_by text,
  updated_at timestamptz not null default now(),
  constraint nero_registration_settings_reviewer_roles_check check (jsonb_typeof(reviewer_role_ids) = 'array'),
  constraint nero_registration_settings_tag_length check (char_length(nickname_tag) <= 24),
  constraint nero_registration_settings_template_length check (char_length(nickname_template) between 1 and 100),
  constraint nero_registration_settings_banner_https check (banner_url is null or banner_url ~ '^https://')
);
create table if not exists public.nero_registration_records (
  id uuid primary key default gen_random_uuid(),
  guild_id text not null references public.guild_settings(guild_id) on delete cascade,
  user_id text not null,
  city_name text not null,
  player_id text not null,
  whatsapp text not null,
  evidence_url text not null,
  status text not null default 'pending',
  submitted_at timestamptz not null default now(),
  reviewed_by text,
  reviewed_at timestamptz,
  rejection_reason text,
  applied_tag text,
  nickname_before text,
  nickname_after text,
  discord_message_id text,
  log_channel_id text,
  constraint nero_registration_records_status_check check (status in ('pending','approved','rejected')),
  constraint nero_registration_records_city_name_check check (char_length(city_name) between 1 and 90),
  constraint nero_registration_records_player_id_check check (char_length(player_id) between 1 and 32),
  constraint nero_registration_records_whatsapp_check check (char_length(whatsapp) between 8 and 24),
  constraint nero_registration_records_evidence_https check (evidence_url ~ '^https://'),
  constraint nero_registration_records_review_consistency check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  )
);
create index if not exists nero_registration_records_guild_status_date_idx
  on public.nero_registration_records (guild_id, status, submitted_at desc);
create index if not exists nero_registration_records_user_date_idx
  on public.nero_registration_records (guild_id, user_id, submitted_at desc);
alter table public.nero_registration_settings enable row level security;
alter table public.nero_registration_records enable row level security;
