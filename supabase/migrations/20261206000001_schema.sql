-- Passwerk schema. Every row carries organisation_id; composite foreign keys keep
-- child rows inside the same organisation as their parent.
create extension if not exists pgcrypto with schema extensions;

create type public.member_role as enum ('admin', 'manager', 'checker', 'worker');
create type public.worker_type as enum ('employee', 'contractor', 'visitor');
create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.card_status as enum ('active', 'suspended', 'revoked');
create type public.access_direction as enum ('in', 'out');

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  logo_path text check (char_length(logo_path) <= 300),
  accent text not null default '#2F5BFF' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  lost_card_contact text check (char_length(lost_card_contact) <= 120),
  join_code text unique check (join_code ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
  retention_months int not null default 12 check (retention_months between 1 and 120),
  is_sandbox boolean not null default false,
  created_at timestamptz not null default now()
);

-- MVP: one organisation per account.
create table public.memberships (
  user_id uuid not null unique references auth.users (id) on delete cascade,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  role public.member_role not null,
  display_name text check (char_length(display_name) <= 254),
  created_at timestamptz not null default now(),
  primary key (user_id, organisation_id)
);
create index on public.memberships (organisation_id);

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  address text check (char_length(address) <= 200),
  created_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create index on public.sites (organisation_id);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  unique (organisation_id, name),
  unique (id, organisation_id)
);

create table public.worker_profiles (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text check (char_length(email) <= 254),
  trade_id uuid,
  employer text check (char_length(employer) <= 120),
  worker_type public.worker_type not null default 'contractor',
  photo_path text check (char_length(photo_path) <= 300),
  photo_status public.review_status,
  photo_reason text check (char_length(photo_reason) <= 300),
  locale text not null default 'en' check (locale in ('en', 'de', 'fr', 'es', 'it', 'pl')),
  created_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (trade_id, organisation_id) references public.trades (id, organisation_id) on delete set null (trade_id)
);
create index on public.worker_profiles (organisation_id);

create table public.credential_types (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text check (char_length(category) <= 60),
  validity_months int check (validity_months between 1 and 240),
  evidence_required boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organisation_id, name),
  unique (id, organisation_id)
);

create table public.requirements (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  site_id uuid not null,
  trade_id uuid not null,
  credential_type_id uuid not null,
  primary key (site_id, trade_id, credential_type_id),
  foreign key (site_id, organisation_id) references public.sites (id, organisation_id) on delete cascade,
  foreign key (trade_id, organisation_id) references public.trades (id, organisation_id) on delete cascade,
  foreign key (credential_type_id, organisation_id) references public.credential_types (id, organisation_id) on delete cascade
);
create index on public.requirements (organisation_id);

create table public.credentials (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  worker_id uuid not null,
  credential_type_id uuid not null,
  issued_on date not null,
  expires_on date check (expires_on is null or expires_on >= issued_on),
  file_path text check (char_length(file_path) <= 300),
  status public.review_status not null default 'pending',
  reviewer_id uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  reason text check (char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  foreign key (worker_id, organisation_id) references public.worker_profiles (id, organisation_id) on delete cascade,
  foreign key (credential_type_id, organisation_id) references public.credential_types (id, organisation_id) on delete cascade
);
create index on public.credentials (organisation_id, status);
create index on public.credentials (worker_id);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  worker_id uuid not null,
  id_number text not null unique check (id_number ~ '^PW-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$'),
  status public.card_status not null default 'active',
  issued_at timestamptz not null default now(),
  valid_until date not null,
  unique (id, organisation_id),
  foreign key (worker_id, organisation_id) references public.worker_profiles (id, organisation_id) on delete cascade
);
create unique index cards_one_live_per_worker on public.cards (worker_id) where status <> 'revoked';

-- The QR token lives apart from the card so only the worker and admins can read it.
create table public.card_tokens (
  card_id uuid primary key,
  organisation_id uuid not null,
  token text not null unique check (char_length(token) >= 22),
  foreign key (card_id, organisation_id) references public.cards (id, organisation_id) on delete cascade
);

create table public.access_events (
  id bigint generated always as identity primary key,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  site_id uuid references public.sites (id) on delete set null,
  worker_id uuid references public.worker_profiles (id) on delete set null,
  card_id uuid references public.cards (id) on delete set null,
  checker_id uuid references auth.users (id) on delete set null,
  checker_name text check (char_length(checker_name) <= 254),
  direction public.access_direction not null,
  result text not null check (result in ('clear', 'expiring', 'blocked', 'suspended')),
  reasons jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index on public.access_events (organisation_id, created_at desc);
create index on public.access_events (worker_id, created_at desc);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  email text check (char_length(email) <= 254),
  role public.member_role not null,
  token text not null unique default rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '='),
  locale text not null default 'en' check (locale in ('en', 'de', 'fr', 'es', 'it', 'pl')),
  created_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  organisation_id uuid references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (char_length(kind) <= 60),
  payload jsonb not null default '{}',
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  organisation_id uuid references public.organisations (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.audit_log (organisation_id, created_at desc);
