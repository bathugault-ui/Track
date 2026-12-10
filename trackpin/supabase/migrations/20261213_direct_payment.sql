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
