-- Cloche « Me prévenir » : le client peut laisser lui-même son adresse e-mail.
-- Il ne voit jamais l'adresse saisie par le studio (seulement une version masquée)
-- et ne peut pas la remplacer ; il peut changer ou retirer celle qu'il a donnée.
alter table public.projects add column if not exists client_email_by_client boolean not null default false;

create or replace function public.get_shared_email_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v public.projects;
  v_masked text;
begin
  select * into v from public.projects where char_length(p_token) >= 16 and share_token = p_token;
  if v.id is null then
    raise exception 'Lien de partage invalide';
  end if;
  if v.client_email is not null and position('@' in v.client_email) > 1 then
    v_masked := left(v.client_email, 1) || '•••@' || split_part(v.client_email, '@', 2);
  end if;
  return jsonb_build_object(
    'has_email', v.client_email is not null,
    'masked', v_masked,
    'by_client', v.client_email_by_client,
    'notify', coalesce(v.client_notify, true) and v.client_unsubscribed_at is null
  );
end;
$$;

create or replace function public.set_shared_client_email(p_token text, p_email text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v public.projects;
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  select * into v from public.projects where char_length(p_token) >= 16 and share_token = p_token for update;
  if v.id is null then
    raise exception 'Lien de partage invalide';
  end if;
  if v.client_email is not null and not v.client_email_by_client then
    raise exception 'Adresse déjà renseignée par le studio';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$') then
    raise exception 'Adresse e-mail invalide';
  end if;

  update public.projects
  set client_email = v_email,
      client_email_by_client = v_email is not null,
      client_notify = true,
      client_unsubscribed_at = null
  where id = v.id;

  return public.get_shared_email_status(p_token);
end;
$$;

revoke all on function public.get_shared_email_status(text) from public;
revoke all on function public.set_shared_client_email(text, text) from public;
grant execute on function public.get_shared_email_status(text) to anon, authenticated;
grant execute on function public.set_shared_client_email(text, text) to anon, authenticated;
