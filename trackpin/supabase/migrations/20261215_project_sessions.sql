-- Session MAO liée à un projet (logiciel, chemin du fichier sur l'ordinateur du studio, note).
-- Visible uniquement par le propriétaire : la table projects n'est lisible que par lui (RLS),
-- et get_shared_project ne renvoie au client que des champs listés explicitement.
alter table public.projects
  add column if not exists session_daw text,
  add column if not exists session_path text,
  add column if not exists session_note text;

alter table public.projects drop constraint if exists projects_session_daw_check;
alter table public.projects add constraint projects_session_daw_check
  check (session_daw is null or char_length(session_daw) <= 40);
alter table public.projects drop constraint if exists projects_session_path_check;
alter table public.projects add constraint projects_session_path_check
  check (session_path is null or char_length(session_path) <= 600);
alter table public.projects drop constraint if exists projects_session_note_check;
alter table public.projects add constraint projects_session_note_check
  check (session_note is null or char_length(session_note) <= 1000);
