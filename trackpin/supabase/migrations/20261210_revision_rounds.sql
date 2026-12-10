-- Tours de révision (10 décembre 2026) : à exécuter une fois dans Supabase › SQL Editor.
-- Sans effet sur les données existantes ; schema.sql contient déjà ces changements.

-- Tours de révision : nombre de tours inclus dans le prix, choisi par le studio (null = sans limite).
-- Un tour = une nouvelle version livrée après les retours du client. Le client signale qu'il a fini
-- ses retours sur une version (feedback_sent_*), écrit uniquement par send_shared_feedback.
alter table public.projects add column if not exists revision_rounds smallint;
alter table public.projects drop constraint if exists projects_revision_rounds_check;
alter table public.projects add constraint projects_revision_rounds_check check (revision_rounds is null or revision_rounds between 1 and 20);
alter table public.projects add column if not exists feedback_sent_version text;
alter table public.projects add column if not exists feedback_sent_at timestamptz;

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

revoke all on function public.send_shared_feedback(text) from public;
grant execute on function public.send_shared_feedback(text) to anon, authenticated;
