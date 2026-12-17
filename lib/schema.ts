// Estrutura do banco. É aplicada automaticamente no primeiro acesso (lib/db.ts).
// RLS ligado sem políticas: no Supabase, impede leitura pela API pública do projeto.
export const SCHEMA = `
create table if not exists np_targets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('mikrotik','roteador','roteador_camera','ont_camera','outro')),
  host text not null,
  method text not null check (method in ('tcp','http','https','icmp')),
  port integer check (port between 1 and 65535),
  interval_min integer not null,
  latency_limit_ms integer not null,
  failure_limit integer not null,
  flap_limit integer not null,
  refused_is_up boolean not null default true,
  active boolean not null default true,
  status text not null default 'unknown',
  diagnosis text,
  notified_status text not null default 'unknown',
  last_check_at timestamptz,
  next_check_at timestamptz not null default now(),
  last_latency_ms real,
  last_error text,
  baseline_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists np_targets_due on np_targets (next_check_at) where active;

create table if not exists np_readings (
  id bigserial primary key,
  target_id uuid not null references np_targets(id) on delete cascade,
  at timestamptz not null,
  ok boolean not null,
  latency_ms real,
  error text
);
create index if not exists np_readings_target on np_readings (target_id, at desc);
create index if not exists np_readings_at on np_readings (at);

create table if not exists np_daily (
  target_id uuid not null references np_targets(id) on delete cascade,
  day date not null,
  checks integer not null default 0,
  ok_checks integer not null default 0,
  lat_sum double precision not null default 0,
  lat_max real,
  monitored_s double precision not null default 0,
  offline_s double precision not null default 0,
  primary key (target_id, day)
);

create table if not exists np_incidents (
  id bigserial primary key,
  target_id uuid not null references np_targets(id) on delete cascade,
  status text not null,
  diagnosis text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  summary text not null
);
create index if not exists np_incidents_target on np_incidents (target_id, started_at desc);

create table if not exists np_alerts (
  id bigserial primary key,
  target_id uuid references np_targets(id) on delete cascade,
  event text not null,
  at timestamptz not null default now(),
  message text not null,
  telegram text not null default 'pendente',
  whatsapp text not null default 'pendente'
);
create index if not exists np_alerts_target on np_alerts (target_id, at desc);

create table if not exists np_meta (
  key text primary key,
  at timestamptz not null default now()
);

alter table np_meta add column if not exists value text;
alter table np_targets add column if not exists alarm_at timestamptz;
alter table np_targets add column if not exists maint_until timestamptz;
alter table np_daily add column if not exists maint_s double precision not null default 0;
alter table np_alerts add column if not exists push integer;

-- v9: tipos Roteador/Câmera e ONT/Câmera (bancos antigos tinham só mikrotik, roteador e outro)
do $$
declare c text;
begin
  for c in select conname from pg_constraint
    where conrelid = 'np_targets'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table np_targets drop constraint %I', c);
  end loop;
end $$;
alter table np_targets add constraint np_targets_kind_check check (kind in ('mikrotik','roteador','roteador_camera','ont_camera','outro'));

create table if not exists np_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  status text not null default 'pending' check (status in ('pending','active','disabled')),
  secret text not null,
  must_change boolean not null default false,
  ver integer not null default 1,
  failed integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  last_login timestamptz
);

-- user_id vazio = aparelho do administrador
create table if not exists np_push (
  endpoint text primary key,
  user_id uuid references np_users(id) on delete cascade,
  device text not null,
  test boolean not null default false,
  seen_at timestamptz not null default now(),
  silenced_at timestamptz
);

-- Gráfico de tráfego dos MikroTik: o próprio equipamento envia os contadores da WAN a cada minuto.
-- traffic_token guarda só o hash (sha256) do token que vai no script.
alter table np_targets add column if not exists traffic_iface text;
alter table np_targets add column if not exists traffic_token text;
alter table np_targets add column if not exists traffic_rx bigint;
alter table np_targets add column if not exists traffic_tx bigint;
alter table np_targets add column if not exists traffic_at timestamptz;
create unique index if not exists np_targets_traffic_token on np_targets (traffic_token);

create table if not exists np_traffic (
  target_id uuid not null references np_targets(id) on delete cascade,
  at timestamptz not null,
  rx_bps real not null,
  tx_bps real not null,
  primary key (target_id, at)
);
create index if not exists np_traffic_at on np_traffic (at);

-- v10: atendimentos (só o administrador vê). value em reais, com centavos.
create table if not exists np_services (
  id bigserial primary key,
  day date not null,
  place text not null,
  description text not null,
  status text not null default 'aberto' check (status in ('aberto','pendente','resolvido')),
  value numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists np_services_day on np_services (day desc);

-- v11: permissão de cada conta: viewer (só vê), descricao (edita a descrição dos atendimentos) ou admin (acesso ADM total)
alter table np_users add column if not exists role text not null default 'viewer';
-- v12: descrição livre de cada ponto (editada por quem tem a permissão "descricao" ou acesso ADM)
alter table np_targets add column if not exists description text;

alter table np_services enable row level security;
alter table np_traffic enable row level security;
alter table np_users enable row level security;
alter table np_push enable row level security;
alter table np_targets enable row level security;
alter table np_readings enable row level security;
alter table np_daily enable row level security;
alter table np_incidents enable row level security;
alter table np_alerts enable row level security;
alter table np_meta enable row level security;
`;
