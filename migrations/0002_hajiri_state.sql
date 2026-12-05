create table if not exists hajiri_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
