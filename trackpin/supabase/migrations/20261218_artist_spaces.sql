-- Espace artiste : un lien unique par client qui regroupe tous ses projets avec le studio.
create table if not exists public.studio_clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  email text check (email is null or char_length(email) <= 200),
  token text not null unique default substr(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 1, 24),
  created_at timestamptz not null default now()
);
create unique index if not exists studio_clients_email_idx on public.studio_clients (user_id, lower(email)) where email is not null;
alter table public.studio_clients enable row level security;

drop policy if exists "Artistes : lecture par le studio" on public.studio_clients;
create policy "Artistes : lecture par le studio" on public.studio_clients for select using (auth.uid() = user_id);
drop policy if exists "Artistes : création par le studio" on public.studio_clients;
create policy "Artistes : création par le studio" on public.studio_clients for insert with check (auth.uid() = user_id);
drop policy if exists "Artistes : modification par le studio" on public.studio_clients;
create policy "Artistes : modification par le studio" on public.studio_clients for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Artistes : suppression par le studio" on public.studio_clients;
create policy "Artistes : suppression par le studio" on public.studio_clients for delete using (auth.uid() = user_id);

alter table public.projects add column if not exists client_id uuid references public.studio_clients (id) on delete set null;
create index if not exists projects_client_idx on public.projects (client_id);

-- Un projet ne peut être rattaché qu'à un artiste du même studio
create or replace function public.check_project_client()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  -- E-mail du client changé sans choisir d'artiste : on regroupe à nouveau d'après le nouvel e-mail
  if tg_op = 'UPDATE' and new.client_email is distinct from old.client_email and new.client_id is not distinct from old.client_id then
    new.client_id := null;
  end if;
  if new.client_id is not null then
    if not exists (select 1 from public.studio_clients c where c.id = new.client_id and c.user_id = new.user_id) then
      raise exception 'client_not_owned';
    end if;
  elsif new.client_email is not null and (tg_op = 'INSERT' or new.client_email is distinct from old.client_email) then
    -- Regroupement automatique : même e-mail = même artiste (créé au besoin)
    select c.id into v_id from public.studio_clients c where c.user_id = new.user_id and lower(c.email) = lower(new.client_email);
    if v_id is null then
      insert into public.studio_clients (user_id, name, email)
      values (
        new.user_id,
        left(coalesce(nullif(initcap(trim(regexp_replace(split_part(new.client_email, '@', 1), '[._+-]+', ' ', 'g'))), ''), 'Artiste'), 80),
        lower(new.client_email)
      )
      on conflict do nothing
      returning id into v_id;
      if v_id is null then
        select c.id into v_id from public.studio_clients c where c.user_id = new.user_id and lower(c.email) = lower(new.client_email);
      end if;
    end if;
    new.client_id := v_id;
  end if;
  return new;
end;
$$;

drop trigger if exists projects_client_link on public.projects;
create trigger projects_client_link
  before insert or update of client_id, client_email on public.projects
  for each row execute function public.check_project_client();

-- Projets existants avec un e-mail client : regroupés tout de suite (un artiste par e-mail et par studio)
insert into public.studio_clients (user_id, name, email)
select distinct on (p.user_id, lower(p.client_email))
  p.user_id,
  left(coalesce(nullif(initcap(trim(regexp_replace(split_part(p.client_email, '@', 1), '[._+-]+', ' ', 'g'))), ''), 'Artiste'), 80),
  lower(p.client_email)
from public.projects p
where p.client_email is not null and p.client_id is null
on conflict do nothing;

update public.projects p
set client_id = c.id
from public.studio_clients c
where p.client_id is null and p.client_email is not null and c.user_id = p.user_id and lower(c.email) = lower(p.client_email);

-- Lecture publique de l'espace (lien de l'artiste) : seulement des champs sûrs
create or replace function public.get_artist_space(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'artist', jsonb_build_object('name', c.name),
    'studio', (
      select jsonb_build_object(
        'name', coalesce(nullif(trim(pr.studio_name), ''), 'Studio'),
        'tagline', pr.studio_tagline,
        'contact', pr.studio_contact,
        'accent', pr.studio_accent,
        'logo_path', pr.studio_logo_path
      )
      from public.profiles pr where pr.id = c.user_id
    ),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', p.title,
        'share_token', p.share_token,
        'created_at', p.created_at,
        'price_cents', p.price_cents,
        'currency', p.currency,
        'is_paid', p.is_paid,
        'has_master', p.master_file_path is not null,
        'approved_at', p.approved_at,
        'approved_version', p.approved_version,
        'feedback_sent_version', p.feedback_sent_version,
        'versions', (select count(*) from public.project_versions v where v.project_id = p.id),
        'last_version', (select v.label from public.project_versions v where v.project_id = p.id order by v.created_at desc limit 1),
        'last_version_at', (select max(v.created_at) from public.project_versions v where v.project_id = p.id),
        'open_notes', (select count(*) from public.comments cm where cm.project_id = p.id and cm.author_role = 'client' and cm.parent_id is null and not cm.resolved),
        'unread_from_studio', (select count(*) from public.project_messages m where m.project_id = p.id and m.author_role <> 'client' and m.read_at is null)
      ) order by coalesce((select max(v.created_at) from public.project_versions v where v.project_id = p.id), p.created_at) desc)
      from public.projects p where p.client_id = c.id
    ), '[]'::jsonb)
  )
  from public.studio_clients c
  where char_length(p_token) >= 16 and c.token = p_token;
$$;

revoke all on function public.get_artist_space(text) from public;
grant execute on function public.get_artist_space(text) to anon, authenticated;
