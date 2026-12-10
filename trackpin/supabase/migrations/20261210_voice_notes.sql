-- Notes vocales (10 décembre 2026) : à exécuter une fois dans Supabase › SQL Editor.
-- Sans effet sur les données existantes ; le fichier schema.sql complet contient déjà ces changements.

-- Note vocale : fichier du bucket privé voice-notes (« <project_id>/<uuid>.<ext> ») et sa durée.
-- Une note vocale peut n'avoir aucun texte.
alter table public.comments add column if not exists voice_path text;
alter table public.comments add column if not exists voice_duration_sec numeric;
alter table public.comments drop constraint if exists comments_voice_check;
alter table public.comments add constraint comments_voice_check check (
  (voice_path is null and voice_duration_sec is null)
  or (voice_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webm|m4a|mp4|ogg|mp3|wav)$' and voice_duration_sec between 0.5 and 61)
);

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

revoke all on function public.add_shared_comment(text, text, text, numeric, text, text, uuid, text, numeric) from public;
grant execute on function public.add_shared_comment(text, text, text, numeric, text, text, uuid, text, numeric) to anon, authenticated;

-- voice-notes (PRIVÉ) : notes vocales du client et du studio, 60 s maximum. Écrites et lues
-- uniquement par le serveur (/api/voice), qui vérifie le lien de partage du projet.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-notes', 'voice-notes', false, 3145728,
        array['audio/webm', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/mpeg', 'audio/wav'])
on conflict (id) do update
  set public = false, file_size_limit = 3145728,
      allowed_mime_types = array['audio/webm', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/mpeg', 'audio/wav'];


-- Le studio peut épingler une note vocale sans texte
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
