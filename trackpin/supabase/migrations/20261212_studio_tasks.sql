-- « À faire » du studio : tâches ajoutées à la main, et tâches automatiques masquées.
create table if not exists public.studio_todos (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists studio_todos_user_idx on public.studio_todos(user_id, created_at);
alter table public.studio_todos enable row level security;

drop policy if exists "Tâches du studio : lecture" on public.studio_todos;
create policy "Tâches du studio : lecture" on public.studio_todos
  for select using (auth.uid() = user_id);
drop policy if exists "Tâches du studio : création" on public.studio_todos;
create policy "Tâches du studio : création" on public.studio_todos
  for insert with check (
    auth.uid() = user_id
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  );
drop policy if exists "Tâches du studio : modification" on public.studio_todos;
create policy "Tâches du studio : modification" on public.studio_todos
  for update using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid()))
  );
drop policy if exists "Tâches du studio : suppression" on public.studio_todos;
create policy "Tâches du studio : suppression" on public.studio_todos
  for delete using (auth.uid() = user_id);

-- Tâche automatique masquée : la clé inclut son libellé, elle revient si la situation change.
create table if not exists public.studio_hidden_tasks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_key text not null check (char_length(task_key) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (user_id, task_key)
);
alter table public.studio_hidden_tasks enable row level security;

drop policy if exists "Tâches masquées : lecture" on public.studio_hidden_tasks;
create policy "Tâches masquées : lecture" on public.studio_hidden_tasks
  for select using (auth.uid() = user_id);
drop policy if exists "Tâches masquées : ajout" on public.studio_hidden_tasks;
create policy "Tâches masquées : ajout" on public.studio_hidden_tasks
  for insert with check (auth.uid() = user_id);
drop policy if exists "Tâches masquées : retrait" on public.studio_hidden_tasks;
create policy "Tâches masquées : retrait" on public.studio_hidden_tasks
  for delete using (auth.uid() = user_id);
