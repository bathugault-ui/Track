-- Mot du studio à chaque version (affiché en haut de la page client, repris dans l'e-mail)
alter table public.project_versions add column if not exists studio_note text;
alter table public.project_versions drop constraint if exists project_versions_studio_note_len;
alter table public.project_versions add constraint project_versions_studio_note_len check (studio_note is null or char_length(studio_note) <= 600);

-- « Je suis dessus » : dernier passage du studio sur le projet (rafraîchi tant qu'il y travaille)
alter table public.projects add column if not exists studio_working_at timestamptz;

-- Page client : renvoie aussi ces deux informations
CREATE OR REPLACE FUNCTION public.get_shared_project(p_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    'studio_working_at', p.studio_working_at,
    'sections', p.sections,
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
        'studio_note', v.studio_note,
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
        'end_sec', c.end_sec,
        'created_at', c.created_at
      ) order by c.timestamp_sec, c.created_at)
      from public.comments c where c.project_id = p.id
    ), '[]'::jsonb)
  )
  from public.projects p
  where char_length(p_token) >= 16
    and p.share_token = p_token;
$function$;
