-- ============================================================================
-- TRACKPIN V2 — SCHEMA BASE DE DONNEES & SECURITE RLS (SUPABASE)
-- Exécutez ce script complet dans Supabase > SQL Editor
-- ============================================================================

-- 1. Profils créateurs (Ingés son, Beatmakers, Podcasteurs)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  full_name text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  lemonsqueezy_customer_id text,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;

create policy "Lecture profil par propriétaire"
  on public.profiles for select using (auth.uid() = id);

create policy "Mise à jour profil par propriétaire"
  on public.profiles for update using (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, split_part(new.email, '@', 1))
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Projets audio & Coffret de livraison Pay-to-Unlock
create table if not exists public.projects (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text not null,
  bpm numeric not null default 120,
  share_token text unique not null default encode(gen_random_bytes(12), 'hex'),

  -- Paramètres de livraison payante & Watermark anti-rip
  price_cents integer not null default 0,
  currency text not null default 'eur',
  is_paid boolean not null default false,
  watermark_enabled boolean not null default true,
  watermark_interval_sec integer not null default 20,
  payment_reference text,

  created_at timestamptz default now()
);

alter table public.projects enable row level security;

create policy "Lecture publique via lien de partage"
  on public.projects for select using (true);

create policy "Création projet par propriétaire"
  on public.projects for insert with check (auth.uid() = user_id);

create policy "Suppression projet par propriétaire"
  on public.projects for delete using (auth.uid() = user_id);

create policy "Mise à jour projet par propriétaire"
  on public.projects for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Protection critique : empêche toute modification de is_paid depuis le navigateur
create or replace function public.protect_payment_status()
returns trigger as $$
begin
  if current_setting('role') <> 'service_role' then
    new.is_paid := old.is_paid;
    new.payment_reference := old.payment_reference;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists lock_is_paid_column on public.projects;
create trigger lock_is_paid_column
  before update on public.projects
  for each row execute procedure public.protect_payment_status();

-- 3. Versions audio d'un projet (V1 Mix Brut, V2 Rev, V3 Master...)
create table if not exists public.project_versions (
  id uuid default gen_random_uuid() primary key,
  project_id uuid references public.projects(id) on delete cascade not null,
  label text not null default 'V1',
  file_path text not null,
  master_file_path text,
  duration_seconds numeric default 0,
  lufs_integrated numeric default -14.0,
  peaks jsonb,
  created_at timestamptz default now()
);

alter table public.project_versions enable row level security;

create policy "Lecture publique des versions"
  on public.project_versions for select using (true);

create policy "Gestion des versions par le créateur"
  on public.project_versions for all
  using (
    exists (
      select 1 from public.projects
      where projects.id = project_versions.project_id
      and projects.user_id = auth.uid()
    )
  );

-- 4. Commentaires horodatés
create table if not exists public.comments (
  id uuid default gen_random_uuid() primary key,
  project_id uuid references public.projects(id) on delete cascade not null,
  version_label text not null default 'V1',
  author_name text not null,
  author_role text not null default 'client' check (author_role in ('creator', 'client')),
  timestamp_sec numeric not null,
  category text not null default 'mix' check (category in ('mix', 'vocal', 'arrangement', 'approved')),
  content text not null,
  resolved boolean not null default false,
  created_at timestamptz default now()
);

alter table public.comments enable row level security;

create policy "Lecture publique des commentaires"
  on public.comments for select using (true);

create policy "Ajout de commentaire client sans compte"
  on public.comments for insert
  with check (char_length(content) > 0 and char_length(author_name) > 0);

create policy "Validation commentaire par le créateur"
  on public.comments for update
  using (
    exists (
      select 1 from public.projects
      where projects.id = comments.project_id
      and projects.user_id = auth.uid()
    )
  );

-- 5. Buckets de stockage Supabase Storage
-- Bucket public pour l'écoute streaming (MP3/WAV)
insert into storage.buckets (id, name, public)
values ('audio-files', 'audio-files', true)
on conflict (id) do nothing;

-- Bucket privé pour les Masters 24-bit verrouillés jusqu'au paiement
insert into storage.buckets (id, name, public)
values ('locked-masters', 'locked-masters', false)
on conflict (id) do nothing;

create policy "Lecture publique audio-files"
  on storage.objects for select using (bucket_id = 'audio-files');

create policy "Upload audio-files par utilisateur connecté"
  on storage.objects for insert
  with check (bucket_id = 'audio-files' and auth.role() = 'authenticated');

create policy "Upload locked-masters par utilisateur connecté"
  on storage.objects for insert
  with check (bucket_id = 'locked-masters' and auth.role() = 'authenticated');
