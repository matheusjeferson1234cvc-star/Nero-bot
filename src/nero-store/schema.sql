begin;
create table if not exists public.nero_store_wallets (
 discord_id text not null check (discord_id ~ '^[0-9]{17,20}$'),
 test_mode boolean not null,
 balance_cents bigint not null default 0 check(balance_cents >= 0),
 primary key(discord_id,test_mode)
);
create table if not exists public.nero_store_transactions (
 id uuid primary key default gen_random_uuid(),
 discord_id text not null, test_mode boolean not null,
 delta_cents bigint not null check(delta_cents <> 0),
 idempotency_key text not null unique,
 created_at timestamptz not null default now(),
 foreign key(discord_id,test_mode) references public.nero_store_wallets
);
create table if not exists public.nero_store_payments (
 id uuid primary key default gen_random_uuid(),
 discord_id text not null, test_mode boolean not null,
 provider_id text unique, amount_cents bigint not null check(amount_cents >= 1000),
 status text not null default 'pending' check(status in ('pending','approved','cancelled','refunded')),
 created_at timestamptz not null default now(),
 foreign key(discord_id,test_mode) references public.nero_store_wallets
);
create table if not exists public.nero_store_installations (
 id uuid primary key default gen_random_uuid(),
 discord_id text not null, test_mode boolean not null, guild_id text not null,
 template text not null check(template in ('fac-coop','familia','pm','pc','bope','prf','hospital','comunidade')),
 status text not null default 'pending' check(status in ('pending','running','completed','failed','cancelled')),
 created_at timestamptz not null default now(),
 foreign key(discord_id,test_mode) references public.nero_store_wallets
);
create unique index if not exists nero_store_one_active_installation on public.nero_store_installations(guild_id) where status in ('pending','running');
alter table public.nero_store_wallets enable row level security;
alter table public.nero_store_transactions enable row level security;
alter table public.nero_store_payments enable row level security;
alter table public.nero_store_installations enable row level security;
revoke all on public.nero_store_wallets,public.nero_store_transactions,public.nero_store_payments,public.nero_store_installations from public,anon,authenticated;
grant select,insert,update on public.nero_store_wallets,public.nero_store_payments,public.nero_store_installations to service_role;
grant select,insert on public.nero_store_transactions to service_role;
commit;
