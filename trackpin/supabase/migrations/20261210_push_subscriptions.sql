-- Notifications sur téléphone (Web Push) : un abonnement par appareil du studio.
-- Le serveur (clé service) lit les abonnements pour envoyer ; le studio ne voit et ne gère que les siens.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 10 and 1000),
  p256dh text not null check (char_length(p256dh) between 10 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  device text check (char_length(device) <= 120),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Lecture de mes appareils" on public.push_subscriptions;
create policy "Lecture de mes appareils" on public.push_subscriptions
  for select using (auth.uid() = user_id);

drop policy if exists "Suppression de mes appareils" on public.push_subscriptions;
create policy "Suppression de mes appareils" on public.push_subscriptions
  for delete using (auth.uid() = user_id);

-- Les ajouts passent par l'API (clé service) qui vérifie la session : pas d'insertion directe.
revoke insert, update on public.push_subscriptions from anon, authenticated;
