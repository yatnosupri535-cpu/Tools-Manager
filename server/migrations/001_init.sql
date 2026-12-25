create table if not exists admins (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists licenses (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  member_name text not null default '',
  duration_days int not null check (duration_days between 1 and 30),
  status text not null default 'unused' check (status in ('unused','active','expired','revoked')),
  device_hash text,
  activated_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists device_bindings (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references licenses(id) on delete cascade,
  device_hash text not null,
  bound_at timestamptz not null default now(),
  unbound_at timestamptz
);
