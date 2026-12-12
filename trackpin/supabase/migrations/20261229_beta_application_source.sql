-- D'où vient une candidature /testeur (ex : « client » = bouton « Envoyé avec .wave » d'une page d'écoute).
alter table public.beta_applications add column if not exists source text not null default '' check (char_length(source) <= 40);
