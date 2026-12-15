-- Idempotent baseline schema for fresh local/CI PostgreSQL instances.
-- Allows replaying all supabase/migrations/*.sql and supabase/tests/*.sql
-- from scratch without depending on pre-existing external tables.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $$;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.community_users (
  id uuid primary key default extensions.gen_random_uuid(),
  username text not null unique,
  pin_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.community_sessions (
  token_hash text primary key,
  user_id uuid not null references public.community_users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.blockcraft_blocks (
  id bigint generated always as identity,
  world text not null,
  dim text not null default 'o',
  x integer not null,
  y integer not null,
  z integer not null,
  block integer not null,
  updated_at timestamptz not null default now(),
  primary key (world, dim, x, y, z)
);

create table if not exists public.blockcraft_players (
  world text not null,
  pid text not null,
  name text not null default 'Gracz',
  skin text not null default '',
  x double precision not null default 0,
  y double precision not null default 70,
  z double precision not null default 0,
  dim text not null default 'o',
  yaw double precision not null default 0,
  pitch double precision not null default 0,
  health double precision not null default 20,
  hunger double precision not null default 20,
  xp integer not null default 0,
  inv text not null default '[]',
  armor text not null default '[]',
  updated_at timestamptz not null default now(),
  primary key (world, pid)
);

alter table public.community_users enable row level security;
alter table public.community_sessions enable row level security;
alter table public.blockcraft_blocks enable row level security;
alter table public.blockcraft_players enable row level security;
