-- Jauge de stockage (page admin) : place occupée par type de fichier et par studio.
-- Les fichiers sont rangés sous <user_id>/… (originaux, masters, stems, captures d'avis)
-- ou sous <project_id>/… (copies d'écoute, notes vocales) : on remonte au studio propriétaire.
-- Réservée au serveur (clé service_role) : jamais exposée aux visiteurs ni aux studios.
create or replace function public.admin_storage_usage()
returns table (user_id uuid, bucket text, files bigint, bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(u.id, p.user_id) as user_id,
         o.bucket_id as bucket,
         count(*)::bigint as files,
         coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint as bytes
  from storage.objects o
  left join auth.users u on u.id::text = split_part(o.name, '/', 1)
  left join public.projects p on p.id::text = split_part(o.name, '/', 1)
  group by 1, 2
$$;

revoke all on function public.admin_storage_usage() from public, anon, authenticated;
grant execute on function public.admin_storage_usage() to service_role;
