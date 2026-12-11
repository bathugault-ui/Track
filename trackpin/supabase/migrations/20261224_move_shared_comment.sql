-- Glisser une épingle : le client peut déplacer ses propres notes encore ouvertes
-- (pas les réponses, pas les notes du studio, pas les notes déjà corrigées).
create or replace function public.move_shared_comment(
  p_token text,
  p_comment_id uuid,
  p_timestamp_sec numeric,
  p_end_sec numeric default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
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
  if p_timestamp_sec is null or p_timestamp_sec < 0 or p_timestamp_sec > 36000 then
    raise exception 'Moment invalide';
  end if;

  update public.comments
  set timestamp_sec = round(p_timestamp_sec, 2),
      end_sec = case when p_end_sec is null then null else round(p_end_sec, 2) end
  where id = p_comment_id
    and project_id = v_project_id
    and author_role = 'client'
    and parent_id is null
    and resolved = false
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Note introuvable';
  end if;
  return jsonb_build_object('id', v_row.id, 'timestamp_sec', v_row.timestamp_sec, 'end_sec', v_row.end_sec);
end;
$$;

revoke all on function public.move_shared_comment(text, uuid, numeric, numeric) from public;
grant execute on function public.move_shared_comment(text, uuid, numeric, numeric) to anon, authenticated;
