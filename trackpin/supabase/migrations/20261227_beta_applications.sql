-- Page publique /testeur : candidatures à la bêta, lues et traitées depuis /admin (propriétaire).
create table if not exists public.beta_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) between 5 and 200),
  role text not null check (role in ('inge', 'beatmaker', 'les-deux', 'artiste')),
  handle text not null default '' check (char_length(handle) <= 200),
  volume text not null default '' check (volume in ('', '1-3', '4-10', '10+')),
  current_tool text not null default '' check (char_length(current_tool) <= 60),
  message text not null default '' check (char_length(message) <= 600),
  status text not null default 'new' check (status in ('new', 'invited', 'archived')),
  invited_at timestamptz
);
create unique index if not exists beta_applications_email_key on public.beta_applications (lower(email));
create index if not exists beta_applications_created_idx on public.beta_applications (created_at desc);
alter table public.beta_applications enable row level security; -- aucune policy : illisible depuis le navigateur

-- Envoi du formulaire (sans compte). Une seule candidature par e-mail : renvoyer met à jour la précédente.
create or replace function public.submit_beta_application(
  p_name text,
  p_email text,
  p_role text,
  p_handle text default '',
  p_volume text default '',
  p_current text default '',
  p_message text default ''
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
    raise exception 'invalid_email';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'invalid_name';
  end if;
  -- Garde-fou anti-robot : au plus 60 candidatures par heure pour tout le site.
  if (select count(*) from public.beta_applications where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited';
  end if;
  insert into public.beta_applications (name, email, role, handle, volume, current_tool, message)
  values (
    trim(p_name),
    v_email,
    p_role,
    left(trim(coalesce(p_handle, '')), 200),
    coalesce(p_volume, ''),
    left(trim(coalesce(p_current, '')), 60),
    left(trim(coalesce(p_message, '')), 600)
  )
  on conflict ((lower(email))) do update set
    name = excluded.name,
    role = excluded.role,
    handle = excluded.handle,
    volume = excluded.volume,
    current_tool = excluded.current_tool,
    message = excluded.message;
  return true;
end;
$$;
revoke all on function public.submit_beta_application(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_beta_application(text, text, text, text, text, text, text) to anon, authenticated;
