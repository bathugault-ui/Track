-- Notifications côté client (Web Push) : le client d'un projet peut être prévenu sur son téléphone ou son ordinateur.
-- Pas de compte client : l'abonnement est lié au projet et passe uniquement par l'API (clé service), qui vérifie le lien d'écoute.

create table if not exists public.client_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  endpoint text not null check (char_length(endpoint) between 10 and 1000),
  p256dh text not null check (char_length(p256dh) between 10 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  device text check (char_length(device) <= 120),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  unique (project_id, endpoint)
);

create index if not exists client_push_subscriptions_project_idx on public.client_push_subscriptions (project_id);

alter table public.client_push_subscriptions enable row level security;
-- Aucune règle : ni le client ni le studio n'y accèdent directement.
revoke all on public.client_push_subscriptions from anon, authenticated;
