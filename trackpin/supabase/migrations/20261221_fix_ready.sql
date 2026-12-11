-- Tableau des corrections du studio : une note cochée « corrigée dans ma session »
-- passe en « Corrigé » (fixed_in_version) à l'envoi de la version suivante.
-- Réservé au studio : get_shared_project ne renvoie pas ce champ au client.
alter table public.comments add column if not exists fix_ready boolean not null default false;
