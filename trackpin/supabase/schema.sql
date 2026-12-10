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

drop policy if exists "Lecture profil par propriétaire" on public.profiles;
create policy "Lecture profil par propriétaire"
  on public.profiles for select using (auth.uid() = id);

drop policy if exists "Mise à jour profil par propriétaire" on public.profiles;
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

-- Master de livraison : UN fichier par projet (WAV 24 bits), dans le bucket privé locked-masters.
-- Tant qu'il manque, le paiement est refusé (/api/checkout) : on n'encaisse jamais sans master prêt.
alter table public.projects add column if not exists master_file_path text;
alter table public.projects add column if not exists master_file_name text;
alter table public.projects add column if not exists master_size_bytes bigint;

-- Intervalle du bip anti-rip modifiable par le créateur (bouton « Régénérer l'écoute protégée »)
alter table public.projects drop constraint if exists projects_watermark_interval_check;
alter table public.projects add constraint projects_watermark_interval_check
  check (watermark_interval_sec between 8 and 120);

alter table public.projects enable row level security;

-- SÉCURITÉ : plus aucune lecture publique de la table. Un client sans compte
-- n'accède à UN projet que via la fonction get_shared_project(token) plus bas.
drop policy if exists "Lecture publique via lien de partage" on public.projects;
drop policy if exists "Lecture projet par propriétaire" on public.projects;
create policy "Lecture projet par propriétaire"
  on public.projects for select using (auth.uid() = user_id);

drop policy if exists "Création projet par propriétaire" on public.projects;
create policy "Création projet par propriétaire"
  on public.projects for insert with check (auth.uid() = user_id);

drop policy if exists "Suppression projet par propriétaire" on public.projects;
create policy "Suppression projet par propriétaire"
  on public.projects for delete using (auth.uid() = user_id);

drop policy if exists "Mise à jour projet par propriétaire" on public.projects;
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

-- Écoute protégée : MP3 avec bip incrusté, généré par /api/previews (bucket public audio-previews).
-- file_path pointe désormais vers l'original, dans le bucket PRIVÉ audio-originals.
alter table public.project_versions add column if not exists preview_path text;
alter table public.project_versions add column if not exists preview_status text not null default 'pending';
alter table public.project_versions drop constraint if exists project_versions_preview_status_check;
alter table public.project_versions add constraint project_versions_preview_status_check
  check (preview_status in ('none', 'pending', 'processing', 'ready', 'failed'));

alter table public.project_versions enable row level security;

drop policy if exists "Lecture publique des versions" on public.project_versions;
drop policy if exists "Gestion des versions par le créateur" on public.project_versions;
create policy "Gestion des versions par le créateur"
  on public.project_versions for all
  using (
    exists (
      select 1 from public.projects
      where projects.id = project_versions.project_id
      and projects.user_id = auth.uid()
    )
  )
  with check (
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

-- Plus de lecture ni d'écriture publique directe : les clients passent par
-- get_shared_project / add_shared_comment, qui exigent le token de partage.
drop policy if exists "Lecture publique des commentaires" on public.comments;
drop policy if exists "Ajout de commentaire client sans compte" on public.comments;

drop policy if exists "Lecture commentaires par le créateur" on public.comments;
create policy "Lecture commentaires par le créateur"
  on public.comments for select
  using (
    exists (
      select 1 from public.projects
      where projects.id = comments.project_id
      and projects.user_id = auth.uid()
    )
  );

drop policy if exists "Ajout commentaire par le créateur" on public.comments;
create policy "Ajout commentaire par le créateur"
  on public.comments for insert
  with check (
    char_length(content) between 1 and 2000
    and char_length(author_name) between 1 and 80
    and exists (
      select 1 from public.projects
      where projects.id = comments.project_id
      and projects.user_id = auth.uid()
    )
  );

drop policy if exists "Validation commentaire par le créateur" on public.comments;
create policy "Validation commentaire par le créateur"
  on public.comments for update
  using (
    exists (
      select 1 from public.projects
      where projects.id = comments.project_id
      and projects.user_id = auth.uid()
    )
  );

-- 4 bis. Accès client par lien de partage (sans compte)
-- Renvoie UN seul projet, uniquement si le token exact est fourni, sans les
-- champs internes (user_id, payment_reference, file_path, master_file_path).
-- Le client reçoit le chemin de l'écoute protégée ; l'original passe par /api/stream.
create or replace function public.get_shared_project(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'title', p.title,
    'bpm', p.bpm,
    'share_token', p.share_token,
    'price_cents', p.price_cents,
    'currency', p.currency,
    'is_paid', p.is_paid,
    'watermark_enabled', p.watermark_enabled,
    'watermark_interval_sec', p.watermark_interval_sec,
    'has_master', p.master_file_path is not null,
    'versions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id,
        'project_id', v.project_id,
        'label', v.label,
        'preview_path', v.preview_path,
        'preview_status', v.preview_status,
        'duration_seconds', v.duration_seconds,
        'lufs_integrated', v.lufs_integrated,
        'peaks', v.peaks,
        'created_at', v.created_at
      ) order by v.created_at)
      from public.project_versions v where v.project_id = p.id
    ), '[]'::jsonb),
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'project_id', c.project_id,
        'version_label', c.version_label,
        'author_name', c.author_name,
        'author_role', c.author_role,
        'timestamp_sec', c.timestamp_sec,
        'category', c.category,
        'content', c.content,
        'resolved', c.resolved,
        'created_at', c.created_at
      ) order by c.timestamp_sec)
      from public.comments c where c.project_id = p.id
    ), '[]'::jsonb)
  )
  from public.projects p
  where char_length(p_token) >= 16
    and p.share_token = p_token;
$$;

-- Ajout d'une note par un client sans compte : le projet est retrouvé via le token,
-- le rôle est forcé à 'client' et les longueurs sont bornées.
create or replace function public.add_shared_comment(
  p_token text,
  p_version_label text,
  p_author_name text,
  p_timestamp_sec numeric,
  p_category text,
  p_content text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_row public.comments;
begin
  select id into v_project_id
  from public.projects
  where char_length(p_token) >= 16 and share_token = p_token;

  if v_project_id is null then
    raise exception 'Lien de partage invalide';
  end if;

  if coalesce(char_length(trim(p_author_name)), 0) not between 1 and 80
     or coalesce(char_length(trim(p_content)), 0) not between 1 and 2000
     or coalesce(char_length(p_version_label), 0) not between 1 and 60
     or p_timestamp_sec is null or p_timestamp_sec < 0 or p_timestamp_sec > 36000
     or p_category not in ('mix', 'vocal', 'arrangement', 'approved') then
    raise exception 'Commentaire invalide';
  end if;

  insert into public.comments
    (project_id, version_label, author_name, author_role, timestamp_sec, category, content, resolved)
  values
    (v_project_id, p_version_label, trim(p_author_name), 'client', p_timestamp_sec, p_category, trim(p_content), false)
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.get_shared_project(text) from public;
revoke all on function public.add_shared_comment(text, text, text, numeric, text, text) from public;
grant execute on function public.get_shared_project(text) to anon, authenticated;
grant execute on function public.add_shared_comment(text, text, text, numeric, text, text) to anon, authenticated;

-- 5. Buckets de stockage Supabase Storage
-- audio-originals (PRIVÉ)  : fichiers d'origine uploadés par le créateur, sans bip.
--                            Lus par le créateur (son dossier) ou via lien signé /api/stream après règlement.
-- audio-previews  (PUBLIC) : écoutes protégées avec bip incrusté, écrites uniquement par le serveur.
-- locked-masters  (PRIVÉ)  : Masters WAV 24-bit, livrés via lien signé /api/download après règlement.
insert into storage.buckets (id, name, public)
values ('audio-originals', 'audio-originals', false)
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public)
values ('audio-previews', 'audio-previews', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('locked-masters', 'locked-masters', false)
on conflict (id) do update set public = false;

-- Anciennes règles de la version précédente (bucket audio-files, désormais inutilisé)
drop policy if exists "Lecture publique audio-files" on storage.objects;
drop policy if exists "Upload audio-files par utilisateur connecté" on storage.objects;

-- Chaque créateur ne dépose et ne lit que dans son propre dossier : <user_id>/...
drop policy if exists "Upload audio-originals par le créateur" on storage.objects;
create policy "Upload audio-originals par le créateur"
  on storage.objects for insert
  with check (
    bucket_id = 'audio-originals'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Lecture audio-originals par le créateur" on storage.objects;
create policy "Lecture audio-originals par le créateur"
  on storage.objects for select
  using (
    bucket_id = 'audio-originals'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Upload locked-masters par utilisateur connecté" on storage.objects;
create policy "Upload locked-masters par utilisateur connecté"
  on storage.objects for insert
  with check (
    bucket_id = 'locked-masters'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Le créateur peut remplacer ses fichiers (ancien master, version supprimée) dans son propre dossier
drop policy if exists "Suppression audio-originals par le créateur" on storage.objects;
create policy "Suppression audio-originals par le créateur"
  on storage.objects for delete
  using (
    bucket_id = 'audio-originals'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Lecture locked-masters par le créateur" on storage.objects;
create policy "Lecture locked-masters par le créateur"
  on storage.objects for select
  using (
    bucket_id = 'locked-masters'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Suppression locked-masters par le créateur" on storage.objects;
create policy "Suppression locked-masters par le créateur"
  on storage.objects for delete
  using (
    bucket_id = 'locked-masters'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Aucune règle pour audio-previews : seul le serveur (service_role) y écrit,
-- et la lecture se fait par URL publique, sans possibilité de lister le bucket.
