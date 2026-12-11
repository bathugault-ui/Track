-- Carte d'écoute : combien de temps le client a écouté chaque partie du morceau.
-- 100 cases par version (1 % du morceau chacune), en dixièmes de seconde d'écoute réelle.
-- Écrite par le client (sans compte) via add_listen_heat ; lue par le studio seulement.

create table if not exists public.listen_heat (
  project_id uuid not null references public.projects(id) on delete cascade,
  version_label text not null,
  buckets integer[] not null default array_fill(0, array[100]),
  updated_at timestamptz not null default now(),
  primary key (project_id, version_label),
  constraint listen_heat_buckets_check check (array_length(buckets, 1) = 100)
);

alter table public.listen_heat enable row level security;

drop policy if exists "Carte d'écoute lue par le studio" on public.listen_heat;
create policy "Carte d'écoute lue par le studio"
  on public.listen_heat for select
  using (exists (select 1 from public.projects p where p.id = listen_heat.project_id and p.user_id = auth.uid()));

create or replace function public.add_listen_heat(p_token text, p_version_label text, p_buckets integer[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid;
  v_clean integer[];
begin
  if p_buckets is null or array_length(p_buckets, 1) <> 100 then
    raise exception 'invalid buckets';
  end if;
  select p.id into v_project from public.projects p
  where char_length(p_token) >= 16 and p.share_token = p_token;
  if v_project is null then
    raise exception 'not found';
  end if;
  if not exists (select 1 from public.project_versions v where v.project_id = v_project and v.label = p_version_label) then
    raise exception 'unknown version';
  end if;
  -- Une salve couvre au plus quelques dizaines de secondes : chaque case est bornée
  select array_agg(least(greatest(coalesce(x.b, 0), 0), 600) order by x.i)
    into v_clean
    from unnest(p_buckets) with ordinality as x(b, i);
  if (select sum(c) from unnest(v_clean) c) > 3000 then
    raise exception 'too much';
  end if;
  if (select sum(c) from unnest(v_clean) c) = 0 then
    return;
  end if;

  insert into public.listen_heat as h (project_id, version_label, buckets)
  values (v_project, p_version_label, v_clean)
  on conflict (project_id, version_label) do update
    set buckets = (
          select array_agg(least(coalesce(a.o, 0)::bigint + coalesce(a.n, 0), 2000000000)::integer order by a.i)
          from unnest(h.buckets, excluded.buckets) with ordinality as a(o, n, i)
        ),
        updated_at = now();
end;
$$;

revoke all on function public.add_listen_heat(text, text, integer[]) from public;
grant execute on function public.add_listen_heat(text, text, integer[]) to anon, authenticated;
