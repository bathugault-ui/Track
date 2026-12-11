-- Avis des testeurs (bouton « Donner mon avis »). Écrits et lus uniquement côté serveur
-- (clé service : /api/feedback et /api/admin/*) : RLS activé, aucune politique.
create table if not exists public.beta_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  email text,
  kind text not null default 'idea' check (kind in ('bug', 'idea', 'love', 'other')),
  message text not null check (char_length(message) between 1 and 4000),
  page text check (page is null or char_length(page) <= 300),
  context jsonb not null default '{}'::jsonb,
  screenshot_path text,
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists beta_feedback_created_idx on public.beta_feedback (created_at desc);
alter table public.beta_feedback enable row level security;

-- Captures d'écran jointes : stockage privé, lu via des liens signés par /api/admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback', 'feedback', false, 3145728, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;
