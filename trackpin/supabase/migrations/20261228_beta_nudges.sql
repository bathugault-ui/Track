-- Relances automatiques des testeurs : interrupteur dans beta_settings + journal des e-mails envoyés.
alter table public.beta_settings add column if not exists auto_nudges boolean not null default false;

create table if not exists public.beta_nudges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('sans-projet', 'sans-client', 'inactif', 'stop')),
  status text not null check (status in ('sent', 'failed', 'stop')),
  error text,
  sent_at timestamptz not null default now()
);
-- Une seule relance réussie par étape et par testeur (les échecs peuvent être retentés)
create unique index if not exists beta_nudges_once on public.beta_nudges (user_id, kind) where status <> 'failed';
create index if not exists beta_nudges_sent_idx on public.beta_nudges (sent_at desc);
alter table public.beta_nudges enable row level security; -- aucune policy : serveur uniquement
