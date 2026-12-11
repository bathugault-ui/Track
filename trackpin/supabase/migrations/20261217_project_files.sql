-- Fichiers rattachés à un projet, en plus des versions et du master :
--  - reference : « je veux que ça sonne comme ça » (fichier audio ou lien), ajoutée par le client ou le studio ;
--  - stem      : fichiers livrés avec le master (instru, voix, a cappella…), débloqués au règlement comme le master.
-- Le client sans compte passe uniquement par /api/files (clé service) ; le studio lit ses lignes directement (RLS).
create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('reference', 'stem')),
  added_by text not null check (added_by in ('client', 'creator')),
  label text not null check (char_length(label) between 1 and 120),
  file_name text check (file_name is null or char_length(file_name) <= 200),
  file_path text check (file_path is null or char_length(file_path) <= 400),
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  url text check (url is null or (char_length(url) <= 500 and url ~ '^https://')),
  loudness real,
  ready boolean not null default false,
  created_at timestamptz not null default now(),
  check ((file_path is not null) <> (url is not null)),
  check (kind = 'reference' or url is null)
);
create index if not exists project_files_project_idx on public.project_files (project_id, kind, created_at);
alter table public.project_files enable row level security;

drop policy if exists "Fichiers du projet : lecture par le créateur" on public.project_files;
create policy "Fichiers du projet : lecture par le créateur"
  on public.project_files for select
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

-- Écritures : uniquement via /api/files (clé service), qui vérifie le propriétaire ou le lien client.

-- Références audio du client : bucket privé, lues par liens signés (1 h).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('references', 'references', false, 26214400,
  array['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/flac', 'audio/x-flac'])
on conflict (id) do nothing;
