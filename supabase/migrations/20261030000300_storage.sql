-- =============================================================================
-- Supabase Storage — bucket privé "documents" + bucket "avatars"
-- Chemins : documents/<project_id | general>/<uuid>-<nom>
--           avatars/<user_id>/<fichier>
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

-- Documents : accès dérivé du projet encodé dans le premier segment du chemin.
create policy "documents: lecture selon projet" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and private.can_access_project(private.storage_project_id(name)));

create policy "documents: import selon projet" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documents'
    and private.can_access_project(private.storage_project_id(name))
    and (private.storage_project_id(name) is not null or split_part(name, '/', 1) = 'general')
  );

create policy "documents: suppression" on storage.objects for delete to authenticated
  using (
    bucket_id = 'documents' and (
      private.is_facilitator()
      or (private.can_access_project(private.storage_project_id(name))
          and (owner_id = (select auth.uid())::text
               or private.is_project_lead(private.storage_project_id(name))))
    )
  );

-- Avatars : lecture publique (bucket public), écriture limitée à son propre dossier.
create policy "avatars: lecture" on storage.objects for select to authenticated
  using (bucket_id = 'avatars');
create policy "avatars: écriture personnelle" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy "avatars: mise à jour personnelle" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy "avatars: suppression personnelle" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);
