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

-- Identité du studio affichée sur la page client (nom, slogan, contact, couleur, logo)
alter table public.profiles add column if not exists studio_name text;
alter table public.profiles add column if not exists studio_tagline text;
alter table public.profiles add column if not exists studio_contact text;
alter table public.profiles add column if not exists studio_accent text;
alter table public.profiles add column if not exists studio_logo_path text;
alter table public.profiles drop constraint if exists profiles_studio_check;
alter table public.profiles add constraint profiles_studio_check check (
  coalesce(char_length(studio_name), 0) <= 60
  and coalesce(char_length(studio_tagline), 0) <= 120
  and coalesce(char_length(studio_contact), 0) <= 120
  and (studio_accent is null or studio_accent ~ '^#[0-9a-fA-F]{6}$')
  and (studio_logo_path is null or studio_logo_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$')
);

-- Alertes e-mail du studio (« Te prévenir toi aussi ») : quand un client note, écrit, valide ou paie.
-- alert_email vide = adresse du compte. alert_kinds = types d'alertes voulues.
alter table public.profiles add column if not exists alert_email text;
alter table public.profiles add column if not exists alert_kinds text[] not null default array['note', 'message', 'approved', 'paid'];
alter table public.profiles drop constraint if exists profiles_alert_check;
alter table public.profiles add constraint profiles_alert_check check (
  (alert_email is null
    or (char_length(alert_email) <= 254 and alert_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
  and alert_kinds <@ array['note', 'message', 'approved', 'paid']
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
  insert into public.profiles (id, email, full_name, studio_name)
  values (
    new.id,
    new.email,
    split_part(new.email, '@', 1),
    -- Nom du studio saisi à l'inscription (facultatif)
    nullif(left(trim(coalesce(new.raw_user_meta_data->>'studio_name', '')), 60), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

-- Le plan et l'identifiant client de facturation ne se modifient que côté serveur
create or replace function public.protect_profile_billing()
returns trigger as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.plan := old.plan;
    new.lemonsqueezy_customer_id := old.lemonsqueezy_customer_id;
    new.id := old.id;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists lock_profile_billing on public.profiles;
create trigger lock_profile_billing
  before update on public.profiles
  for each row execute procedure public.protect_profile_billing();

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

-- Validation finale du mix par le client (bouton « Je valide ce mix »).
-- Écrite UNIQUEMENT par approve_shared_project (lien client) ; le créateur peut seulement l'effacer (rouvrir).
alter table public.projects add column if not exists approved_at timestamptz;
alter table public.projects add column if not exists approved_by text;
alter table public.projects add column if not exists approved_version text;

-- Notifications e-mail au client (nouvelle version, réponse du studio, master prêt, paiement reçu).
-- L'adresse n'est visible que du créateur : get_shared_project ne la renvoie jamais.
-- client_notify passe à false quand le client clique « Ne plus recevoir d'e-mails ».
alter table public.projects add column if not exists client_email text;
alter table public.projects add column if not exists client_notify boolean not null default true;
alter table public.projects add column if not exists client_unsubscribed_at timestamptz;

-- Tours de révision : nombre de tours inclus dans le prix, choisi par le studio (null = sans limite).
-- Un tour = une nouvelle version livrée après les retours du client. Le client signale qu'il a fini
-- ses retours sur une version (feedback_sent_*), écrit uniquement par send_shared_feedback.
alter table public.projects add column if not exists revision_rounds smallint;
alter table public.projects drop constraint if exists projects_revision_rounds_check;
alter table public.projects add constraint projects_revision_rounds_check check (revision_rounds is null or revision_rounds between 1 and 20);
alter table public.projects add column if not exists feedback_sent_version text;
alter table public.projects add column if not exists feedback_sent_at timestamptz;
alter table public.projects drop constraint if exists projects_client_email_check;
alter table public.projects add constraint projects_client_email_check
  check (
    client_email is null
    or (char_length(client_email) <= 254 and client_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  );

-- Le désabonnement est la décision du client : le créateur ne peut pas réactiver les e-mails
-- pour la même adresse. Une nouvelle adresse (autre destinataire) repart de zéro.
create or replace function public.protect_client_unsubscribe()
returns trigger as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'UPDATE' and new.client_email is not distinct from old.client_email then
      new.client_unsubscribed_at := old.client_unsubscribed_at;
      if old.client_unsubscribed_at is not null then
        new.client_notify := false;
      end if;
    else
      new.client_unsubscribed_at := null;
    end if;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists lock_client_unsubscribe on public.projects;
create trigger lock_client_unsubscribe
  before insert or update on public.projects
  for each row execute procedure public.protect_client_unsubscribe();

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

-- La validation est la parole du client : depuis le navigateur du créateur (rôles anon / authenticated),
-- on ne peut ni l'écrire ni la modifier, seulement l'effacer entièrement pour rouvrir la validation.
create or replace function public.protect_client_approval()
returns trigger as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.approved_at := null;
      new.approved_by := null;
      new.approved_version := null;
    elsif not (new.approved_at is null and new.approved_by is null and new.approved_version is null) then
      new.approved_at := old.approved_at;
      new.approved_by := old.approved_by;
      new.approved_version := old.approved_version;
    end if;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists lock_client_approval on public.projects;
create trigger lock_client_approval
  before insert or update on public.projects
  for each row execute procedure public.protect_client_approval();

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

-- Fil de discussion : une réponse pointe vers la note d'origine (un seul niveau).
-- fixed_in_version : version dans laquelle le créateur a corrigé la note (ex : « V3 · Voix remontée »).
alter table public.comments add column if not exists parent_id uuid references public.comments(id) on delete cascade;
alter table public.comments add column if not exists fixed_in_version text;
-- Note vocale : fichier du bucket privé voice-notes (« <project_id>/<uuid>.<ext> ») et sa durée.
-- Une note vocale peut n'avoir aucun texte.
alter table public.comments add column if not exists voice_path text;
alter table public.comments add column if not exists voice_duration_sec numeric;
alter table public.comments drop constraint if exists comments_voice_check;
alter table public.comments add constraint comments_voice_check check (
  (voice_path is null and voice_duration_sec is null)
  or (voice_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webm|m4a|mp4|ogg|mp3|wav)$' and voice_duration_sec between 0.5 and 61)
);
create index if not exists comments_parent_id_idx on public.comments(parent_id);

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

-- Une réponse doit viser une note d'origine (pas une réponse) du même projet.
-- Fonction security definer : une politique de comments ne peut pas relire comments sans boucler.
create or replace function public.is_root_comment_of(p_comment_id uuid, p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.comments
    where id = p_comment_id and project_id = p_project_id and parent_id is null
  );
$$;
revoke all on function public.is_root_comment_of(uuid, uuid) from public;
grant execute on function public.is_root_comment_of(uuid, uuid) to authenticated;

drop policy if exists "Ajout commentaire par le créateur" on public.comments;
create policy "Ajout commentaire par le créateur"
  on public.comments for insert
  with check (
    char_length(content) <= 2000
    -- Texte obligatoire, sauf pour une note vocale rangée dans le dossier du projet
    and (char_length(trim(content)) >= 1 or voice_path like project_id::text || '/%')
    and char_length(author_name) between 1 and 80
    and (parent_id is null or public.is_root_comment_of(parent_id, project_id))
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

-- 4. ter Journal des e-mails envoyés au client.
-- Écrit UNIQUEMENT par le serveur (clé service_role) : aucune politique d'insertion pour le navigateur.
-- La contrainte unique (projet, type, référence) empêche d'envoyer deux fois le même e-mail.
create table if not exists public.client_notifications (
  id uuid default gen_random_uuid() primary key,
  project_id uuid references public.projects(id) on delete cascade not null,
  kind text not null check (kind in ('invite', 'new_version', 'reply', 'master_ready', 'paid', 'message')),
  ref_id text not null check (char_length(ref_id) between 1 and 200),
  recipient text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  error text,
  created_at timestamptz default now(),
  unique (project_id, kind, ref_id)
);

create index if not exists client_notifications_project_idx
  on public.client_notifications (project_id, created_at desc);

alter table public.client_notifications enable row level security;

drop policy if exists "Lecture des e-mails par le créateur" on public.client_notifications;
create policy "Lecture des e-mails par le créateur"
  on public.client_notifications for select
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

-- Bases existantes : ajoute le type « message » à la liste autorisée.
alter table public.client_notifications drop constraint if exists client_notifications_kind_check;
alter table public.client_notifications add constraint client_notifications_kind_check
  check (kind in ('invite', 'new_version', 'reply', 'master_ready', 'paid', 'message'));

-- 4 quinquies. Journal des alertes envoyées au studio (même principe que client_notifications).
-- Écrit uniquement par le serveur ; le studio lit le sien.
create table if not exists public.studio_notifications (
  id uuid default gen_random_uuid() primary key,
  project_id uuid references public.projects(id) on delete cascade not null,
  kind text not null check (kind in ('note', 'message', 'approved', 'paid')),
  ref_id text not null check (char_length(ref_id) between 1 and 200),
  recipient text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  error text,
  created_at timestamptz default now(),
  unique (project_id, kind, ref_id)
);

create index if not exists studio_notifications_project_idx
  on public.studio_notifications (project_id, created_at desc);

alter table public.studio_notifications enable row level security;

drop policy if exists "Lecture des alertes par le créateur" on public.studio_notifications;
create policy "Lecture des alertes par le créateur"
  on public.studio_notifications for select
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

-- 4 sexies. « Vu par le client » : ouvertures du lien et écoutes (au moins 10 s d'une version).
-- Écrit UNIQUEMENT par track_shared_activity (lien exigé) ; le studio lit le sien. Aucune adresse IP ni appareil.
create table if not exists public.client_activity (
  id uuid default gen_random_uuid() primary key,
  project_id uuid references public.projects(id) on delete cascade not null,
  kind text not null check (kind in ('open', 'listen')),
  version_label text check (version_label is null or char_length(version_label) between 1 and 60),
  created_at timestamptz not null default now()
);

create index if not exists client_activity_project_idx
  on public.client_activity (project_id, created_at desc);

alter table public.client_activity enable row level security;

drop policy if exists "Lecture du suivi par le créateur" on public.client_activity;
create policy "Lecture du suivi par le créateur"
  on public.client_activity for select
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

revoke insert, update, delete on public.client_activity from anon, authenticated;

-- 4 quater. Messagerie studio ↔ client (une conversation par projet).
-- Le client écrit sans compte via post_shared_message (token exigé) ; le studio écrit directement (RLS).
-- read_at : lu par l'autre partie. Le studio ne peut modifier QUE read_at, et seulement sur les messages du client.
create table if not exists public.project_messages (
  id uuid default gen_random_uuid() primary key,
  project_id uuid references public.projects(id) on delete cascade not null,
  author_role text not null check (author_role in ('creator', 'client')),
  author_name text not null check (char_length(author_name) between 1 and 80),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists project_messages_project_idx
  on public.project_messages (project_id, created_at);
create index if not exists project_messages_unread_idx
  on public.project_messages (project_id) where read_at is null;

alter table public.project_messages enable row level security;

drop policy if exists "Lecture messages par le créateur" on public.project_messages;
create policy "Lecture messages par le créateur"
  on public.project_messages for select
  using (exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()));

drop policy if exists "Envoi message par le créateur" on public.project_messages;
create policy "Envoi message par le créateur"
  on public.project_messages for insert
  with check (
    author_role = 'creator'
    and read_at is null
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  );

drop policy if exists "Lecture des messages du client par le créateur" on public.project_messages;
create policy "Lecture des messages du client par le créateur"
  on public.project_messages for update
  using (
    author_role = 'client'
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
  )
  with check (author_role = 'client');

-- Pas de modification du texte, de l'auteur ni de la date : seule la colonne read_at est modifiable.
revoke update on public.project_messages from anon, authenticated;
grant update (read_at) on public.project_messages to authenticated;
revoke insert, delete on public.project_messages from anon;

-- 4 septies. Compte de paiement de chaque studio (Stripe Connect)
-- Chaque studio relie SON compte Stripe : l'argent du client lui est versé directement.
-- Écrit uniquement par le serveur (/api/payouts, webhook Stripe) : le navigateur peut seulement lire sa ligne.
create table if not exists public.studio_payment_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  stripe_account_id text unique not null check (stripe_account_id ~ '^acct_[A-Za-z0-9]{6,64}$'),
  country text not null check (country ~ '^[A-Z]{2}$'),
  details_submitted boolean not null default false,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  requirements_due integer not null default 0 check (requirements_due >= 0),
  disabled_reason text check (disabled_reason is null or char_length(disabled_reason) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.studio_payment_accounts enable row level security;

drop policy if exists "Lecture compte de paiement par propriétaire" on public.studio_payment_accounts;
create policy "Lecture compte de paiement par propriétaire"
  on public.studio_payment_accounts for select using (auth.uid() = user_id);

revoke insert, update, delete on public.studio_payment_accounts from anon, authenticated;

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
    -- Le studio a-t-il activé le paiement en ligne ? (jamais l'identifiant du compte)
    'payments_ready', coalesce((
      select a.charges_enabled from public.studio_payment_accounts a where a.user_id = p.user_id
    ), false),
    'has_client_email', p.client_email is not null,
    'client_notify', p.client_notify,
    'studio', (
      select jsonb_build_object(
        'name', coalesce(nullif(trim(pr.studio_name), ''), 'Studio'),
        'tagline', pr.studio_tagline,
        'contact', pr.studio_contact,
        'accent', pr.studio_accent,
        'logo_path', pr.studio_logo_path
      )
      from public.profiles pr where pr.id = p.user_id
    ),
    'approved_at', p.approved_at,
    'approved_by', p.approved_by,
    'approved_version', p.approved_version,
    'revision_rounds', p.revision_rounds,
    'feedback_sent_version', p.feedback_sent_version,
    'feedback_sent_at', p.feedback_sent_at,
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
        'parent_id', c.parent_id,
        'fixed_in_version', c.fixed_in_version,
        'voice_path', c.voice_path,
        'voice_duration_sec', c.voice_duration_sec,
        'created_at', c.created_at
      ) order by c.timestamp_sec, c.created_at)
      from public.comments c where c.project_id = p.id
    ), '[]'::jsonb)
  )
  from public.projects p
  where char_length(p_token) >= 16
    and p.share_token = p_token;
$$;

-- Ajout d'une note (ou d'une réponse) par un client sans compte : le projet est retrouvé via le token,
-- le rôle est forcé à 'client' et les longueurs sont bornées. Une réponse reprend le moment,
-- la version et le sujet de la note d'origine, qui doit appartenir au même projet.
drop function if exists public.add_shared_comment(text, text, text, numeric, text, text);
drop function if exists public.add_shared_comment(text, text, text, numeric, text, text, uuid);
create or replace function public.add_shared_comment(
  p_token text,
  p_version_label text,
  p_author_name text,
  p_timestamp_sec numeric,
  p_category text,
  p_content text,
  p_parent_id uuid default null,
  p_voice_path text default null,
  p_voice_duration_sec numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_parent public.comments;
  v_row public.comments;
begin
  select id into v_project_id
  from public.projects
  where char_length(p_token) >= 16 and share_token = p_token;

  if v_project_id is null then
    raise exception 'Lien de partage invalide';
  end if;

  if p_parent_id is not null then
    select * into v_parent from public.comments
    where id = p_parent_id and project_id = v_project_id and parent_id is null;
    if v_parent.id is null then
      raise exception 'Note introuvable';
    end if;
    p_version_label := v_parent.version_label;
    p_timestamp_sec := v_parent.timestamp_sec;
    p_category := v_parent.category;
  end if;

  if coalesce(char_length(trim(p_author_name)), 0) not between 1 and 80
     or coalesce(char_length(trim(p_content)), 0) > 2000
     or (coalesce(char_length(trim(p_content)), 0) = 0 and p_voice_path is null)
     or (p_voice_path is not null and (
          p_voice_path not like v_project_id::text || '/%'
          or p_voice_duration_sec is null or p_voice_duration_sec not between 0.5 and 61))
     or coalesce(char_length(p_version_label), 0) not between 1 and 60
     or p_timestamp_sec is null or p_timestamp_sec < 0 or p_timestamp_sec > 36000
     or p_category not in ('mix', 'vocal', 'arrangement', 'approved') then
    raise exception 'Commentaire invalide';
  end if;

  insert into public.comments
    (project_id, version_label, author_name, author_role, timestamp_sec, category, content, resolved, parent_id,
     voice_path, voice_duration_sec)
  values
    (v_project_id, p_version_label, trim(p_author_name), 'client', p_timestamp_sec, p_category, coalesce(trim(p_content), ''),
     false, p_parent_id, p_voice_path, case when p_voice_path is null then null else round(p_voice_duration_sec, 1) end)
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

-- Validation finale par le client : nom + version exacte, horodatée par le serveur.
-- Si une version plus récente arrive, le client peut valider à nouveau la nouvelle version.
-- Le client signale qu'il a terminé ses retours sur la dernière version (fin de son tour de révision).
create or replace function public.send_shared_feedback(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project public.projects;
  v_label text;
begin
  select * into v_project from public.projects
  where char_length(p_token) >= 16 and share_token = p_token;
  if v_project.id is null then
    raise exception 'Lien de partage invalide';
  end if;

  select label into v_label from public.project_versions
  where project_id = v_project.id
  order by created_at desc
  limit 1;
  if v_label is null then
    raise exception 'Aucune version à commenter';
  end if;

  update public.projects
  set feedback_sent_version = v_label, feedback_sent_at = now()
  where id = v_project.id;

  return jsonb_build_object('feedback_sent_version', v_label, 'feedback_sent_at', now());
end;
$$;

create or replace function public.approve_shared_project(
  p_token text,
  p_name text,
  p_version_label text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_row public.projects;
begin
  select id into v_project_id
  from public.projects
  where char_length(p_token) >= 16 and share_token = p_token;

  if v_project_id is null then
    raise exception 'Lien de partage invalide';
  end if;

  if coalesce(char_length(trim(p_name)), 0) not between 1 and 80 then
    raise exception 'Nom invalide';
  end if;

  if not exists (
    select 1 from public.project_versions
    where project_id = v_project_id and label = p_version_label
  ) then
    raise exception 'Version introuvable';
  end if;

  update public.projects
  set approved_at = now(), approved_by = trim(p_name), approved_version = p_version_label
  where id = v_project_id
  returning * into v_row;

  return jsonb_build_object(
    'approved_at', v_row.approved_at,
    'approved_by', v_row.approved_by,
    'approved_version', v_row.approved_version
  );
end;
$$;

-- Désabonnement (ou réabonnement) du client depuis le lien reçu par e-mail : seul le token suffit.
create or replace function public.set_shared_email_notifications(p_token text, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_value boolean;
begin
  update public.projects
  set client_notify = coalesce(p_enabled, false),
      client_unsubscribed_at = case when coalesce(p_enabled, false) then null else now() end
  where char_length(p_token) >= 16 and share_token = p_token
  returning client_notify into v_value;

  if not found then
    raise exception 'Lien de partage invalide';
  end if;
  return v_value;
end;
$$;

-- Messagerie côté client : lire la conversation (et marquer comme lus les messages du studio).
create or replace function public.get_shared_messages(p_token text, p_mark_read boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
begin
  select id into v_project_id from public.projects
  where char_length(p_token) >= 16 and share_token = p_token;
  if v_project_id is null then
    raise exception 'Lien de partage invalide';
  end if;

  if coalesce(p_mark_read, false) then
    update public.project_messages set read_at = now()
    where project_id = v_project_id and author_role = 'creator' and read_at is null;
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id,
      'author_role', m.author_role,
      'author_name', m.author_name,
      'body', m.body,
      'created_at', m.created_at,
      'read_at', m.read_at
    ) order by m.created_at)
    from (
      select * from public.project_messages
      where project_id = v_project_id
      order by created_at desc
      limit 300
    ) m
  ), '[]'::jsonb);
end;
$$;

-- Messagerie côté client : envoyer un message. Rôle forcé à 'client', longueurs bornées,
-- et limite anti-abus : 30 messages par heure et par projet.
create or replace function public.post_shared_message(p_token text, p_author_name text, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid;
  v_row public.project_messages;
begin
  select id into v_project_id from public.projects
  where char_length(p_token) >= 16 and share_token = p_token;
  if v_project_id is null then
    raise exception 'Lien de partage invalide';
  end if;

  if coalesce(char_length(trim(p_author_name)), 0) not between 1 and 80
     or coalesce(char_length(trim(p_body)), 0) not between 1 and 2000 then
    raise exception 'Message invalide';
  end if;

  if (select count(*) from public.project_messages
      where project_id = v_project_id and author_role = 'client'
        and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Trop de messages : réessayez dans un moment';
  end if;

  insert into public.project_messages (project_id, author_role, author_name, body)
  values (v_project_id, 'client', trim(p_author_name), trim(p_body))
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id, 'author_role', v_row.author_role, 'author_name', v_row.author_name,
    'body', v_row.body, 'created_at', v_row.created_at, 'read_at', v_row.read_at
  );
end;
$$;

revoke all on function public.get_shared_messages(text, boolean) from public;
revoke all on function public.post_shared_message(text, text, text) from public;
grant execute on function public.get_shared_messages(text, boolean) to anon, authenticated;
grant execute on function public.post_shared_message(text, text, text) to anon, authenticated;

-- Suivi côté client : silencieux (ne renvoie rien, ne révèle rien). Ignoré si c'est le studio lui-même
-- qui ouvre son lien. Une ouverture (ou une écoute de la même version) au plus toutes les 30 min,
-- et 200 événements au plus par projet et par jour.
create or replace function public.track_shared_activity(p_token text, p_kind text, p_version_label text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project public.projects;
begin
  if p_kind not in ('open', 'listen') then
    return;
  end if;
  select * into v_project from public.projects
  where char_length(p_token) >= 16 and share_token = p_token;
  if v_project.id is null or v_project.user_id = auth.uid() then
    return;
  end if;

  if p_kind = 'open' then
    p_version_label := null;
  elsif not exists (
    select 1 from public.project_versions
    where project_id = v_project.id and label = p_version_label
  ) then
    return;
  end if;

  if exists (
    select 1 from public.client_activity
    where project_id = v_project.id and kind = p_kind
      and version_label is not distinct from p_version_label
      and created_at > now() - interval '30 minutes'
  ) then
    return;
  end if;

  if (select count(*) from public.client_activity
      where project_id = v_project.id and created_at > now() - interval '1 day') >= 200 then
    return;
  end if;

  insert into public.client_activity (project_id, kind, version_label)
  values (v_project.id, p_kind, p_version_label);
end;
$$;

revoke all on function public.track_shared_activity(text, text, text) from public;
grant execute on function public.track_shared_activity(text, text, text) to anon, authenticated;

revoke all on function public.get_shared_project(text) from public;
revoke all on function public.add_shared_comment(text, text, text, numeric, text, text, uuid, text, numeric) from public;
revoke all on function public.approve_shared_project(text, text, text) from public;
grant execute on function public.get_shared_project(text) to anon, authenticated;
grant execute on function public.add_shared_comment(text, text, text, numeric, text, text, uuid, text, numeric) to anon, authenticated;
grant execute on function public.approve_shared_project(text, text, text) to anon, authenticated;
revoke all on function public.send_shared_feedback(text) from public;
grant execute on function public.send_shared_feedback(text) to anon, authenticated;
revoke all on function public.set_shared_email_notifications(text, boolean) from public;
grant execute on function public.set_shared_email_notifications(text, boolean) to anon, authenticated;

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

-- studio-logos (PUBLIC) : logo du studio affiché au client. Images PNG, JPEG ou WebP, 1 Mo maximum
-- (pas de SVG : il pourrait contenir du script).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-logos', 'studio-logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

-- voice-notes (PRIVÉ) : notes vocales du client et du studio, 60 s maximum. Écrites et lues
-- uniquement par le serveur (/api/voice), qui vérifie le lien de partage du projet.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-notes', 'voice-notes', false, 3145728,
        array['audio/webm', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/mpeg', 'audio/wav'])
on conflict (id) do update
  set public = false, file_size_limit = 3145728,
      allowed_mime_types = array['audio/webm', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/mpeg', 'audio/wav'];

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

drop policy if exists "Upload studio-logos par le créateur" on storage.objects;
create policy "Upload studio-logos par le créateur"
  on storage.objects for insert
  with check (
    bucket_id = 'studio-logos'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Suppression studio-logos par le créateur" on storage.objects;
create policy "Suppression studio-logos par le créateur"
  on storage.objects for delete
  using (
    bucket_id = 'studio-logos'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Aucune règle pour audio-previews : seul le serveur (service_role) y écrit,
-- et la lecture se fait par URL publique, sans possibilité de lister le bucket.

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

-- « À faire » du studio : tâches ajoutées à la main, et tâches automatiques masquées.
create table if not exists public.studio_todos (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists studio_todos_user_idx on public.studio_todos(user_id, created_at);
alter table public.studio_todos enable row level security;

drop policy if exists "Tâches du studio : lecture" on public.studio_todos;
create policy "Tâches du studio : lecture" on public.studio_todos
  for select using (auth.uid() = user_id);
drop policy if exists "Tâches du studio : création" on public.studio_todos;
create policy "Tâches du studio : création" on public.studio_todos
  for insert with check (
    auth.uid() = user_id
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  );
drop policy if exists "Tâches du studio : modification" on public.studio_todos;
create policy "Tâches du studio : modification" on public.studio_todos
  for update using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  );
drop policy if exists "Tâches du studio : suppression" on public.studio_todos;
create policy "Tâches du studio : suppression" on public.studio_todos
  for delete using (auth.uid() = user_id);

-- Tâche automatique masquée : la clé inclut son libellé, elle revient si la situation change.
create table if not exists public.studio_hidden_tasks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_key text not null check (char_length(task_key) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (user_id, task_key)
);
alter table public.studio_hidden_tasks enable row level security;

drop policy if exists "Tâches masquées : lecture" on public.studio_hidden_tasks;
create policy "Tâches masquées : lecture" on public.studio_hidden_tasks
  for select using (auth.uid() = user_id);
drop policy if exists "Tâches masquées : ajout" on public.studio_hidden_tasks;
create policy "Tâches masquées : ajout" on public.studio_hidden_tasks
  for insert with check (auth.uid() = user_id);
drop policy if exists "Tâches masquées : retrait" on public.studio_hidden_tasks;
create policy "Tâches masquées : retrait" on public.studio_hidden_tasks
  for delete using (auth.uid() = user_id);

-- Règlement direct (bêta) : le client paie le studio par virement, PayPal… et le studio débloque le master.
-- Coordonnées de paiement affichées au client sur un projet payant non réglé.
alter table public.profiles add column if not exists studio_payment_info text;
alter table public.profiles drop constraint if exists profiles_studio_payment_info_len;
alter table public.profiles add constraint profiles_studio_payment_info_len
  check (studio_payment_info is null or char_length(studio_payment_info) <= 400);

-- Lecture par le lien client : uniquement pour un projet payant pas encore réglé.
create or replace function public.get_shared_payment_info(p_token text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select pr.studio_payment_info
  from public.projects p
  join public.profiles pr on pr.id = p.user_id
  where p.share_token = p_token
    and p.price_cents > 0
    and p.is_paid = false
  limit 1;
$$;
revoke all on function public.get_shared_payment_info(text) from public;
grant execute on function public.get_shared_payment_info(text) to anon, authenticated;

-- Bêta privée : on ne crée un compte studio qu'avec le lien d'invitation (/beta/<code>).
-- Le code n'est stocké qu'en base (jamais dans le dépôt) ; il est tiré au hasard à la création.
create table if not exists public.beta_settings (
  id boolean primary key default true check (id),
  invite_code text not null check (char_length(invite_code) between 6 and 64),
  gate_enabled boolean not null default true
);
alter table public.beta_settings enable row level security; -- aucune policy : illisible depuis le navigateur
insert into public.beta_settings (id, invite_code) values (true, encode(gen_random_bytes(6), 'hex'))
  on conflict (id) do nothing;

-- Page /beta/<code> : le lien est-il valable ? (ne révèle jamais le code)
create or replace function public.check_beta_code(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.beta_settings where invite_code = p_code)
      or not exists (select 1 from public.beta_settings where gate_enabled);
$$;
revoke all on function public.check_beta_code(text) from public;
grant execute on function public.check_beta_code(text) to anon, authenticated;

-- Garde-fou côté base : sans le bon code, Supabase refuse la création du compte.
create or replace function public.enforce_beta_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  s record;
begin
  select invite_code, gate_enabled into s from public.beta_settings where id;
  if s.gate_enabled and coalesce(new.raw_user_meta_data->>'beta_code', '') is distinct from s.invite_code then
    raise exception 'beta_invite_required';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_beta_invite on auth.users;
create trigger enforce_beta_invite
  before insert on auth.users
  for each row execute procedure public.enforce_beta_invite();
