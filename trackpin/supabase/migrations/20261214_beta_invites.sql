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
