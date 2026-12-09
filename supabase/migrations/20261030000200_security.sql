-- =============================================================================
-- EndoStory Hub — Fonctions de sécurité, triggers, RLS, privilèges
-- Principe : la base est la source de vérité des permissions. Le frontend ne
-- fait qu'adapter l'affichage ; toute écriture est revérifiée ici.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Fonctions d'autorisation (SECURITY DEFINER, search_path verrouillé)
-- ---------------------------------------------------------------------------
create or replace function private.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and is_active);
$$;

create or replace function private.is_facilitator()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'facilitator' and is_active
  );
$$;

create or replace function private.is_project_member(p_project uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.project_members m
    join public.profiles pr on pr.id = m.user_id and pr.is_active
    where m.project_id = p_project and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_project_lead(p_project uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.project_members m
    join public.profiles pr on pr.id = m.user_id and pr.is_active
    where m.project_id = p_project and m.user_id = (select auth.uid()) and m.project_role = 'lead'
  );
$$;

-- Lecture / contribution sur une ressource rattachée à un projet.
-- Ressource sans projet (project_id null) => réservée aux facilitateurs.
create or replace function private.can_access_project(p_project uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_project is null then private.is_facilitator()
    else private.is_facilitator() or private.is_project_member(p_project)
  end;
$$;

-- Modification des informations du projet lui-même.
create or replace function private.can_manage_project(p_project uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_facilitator() or private.is_project_lead(p_project);
$$;

-- Un utilisateur donné (pas forcément l'appelant) a-t-il accès au projet ?
create or replace function private.user_can_access_project(p_user uuid, p_project uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_user and is_active and role = 'facilitator')
      or (p_project is not null and exists (
            select 1 from public.project_members where user_id = p_user and project_id = p_project));
$$;

-- L'appelant partage-t-il un projet avec p_user ? (visibilité des profils)
create or replace function private.shares_project_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project_members a
    join public.project_members b on a.project_id = b.project_id
    where a.user_id = (select auth.uid()) and b.user_id = p_user
  );
$$;

create or replace function private.storage_project_id(p_name text)
returns uuid language plpgsql immutable set search_path = '' as $$
declare v_first text := split_part(p_name, '/', 1);
begin
  if v_first ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_first::uuid;
  end if;
  return null;
end;
$$;

create or replace function private.compute_progress(p_project uuid)
returns smallint language sql stable security definer set search_path = '' as $$
  select coalesce(
    round(100.0 * count(*) filter (where status = 'done')
          / nullif(count(*) filter (where status <> 'cancelled'), 0))::smallint,
    0::smallint)
  from public.tasks
  where project_id = p_project
    -- appel serveur (postgres / service_role, sans JWT utilisateur) ou utilisateur autorisé
    and ((select auth.uid()) is null or private.can_access_project(p_project));
$$;

-- ---------------------------------------------------------------------------
-- 2. Triggers utilitaires
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;

create trigger profiles_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger projects_updated_at before update on public.projects for each row execute function private.set_updated_at();
create trigger tasks_updated_at    before update on public.tasks    for each row execute function private.set_updated_at();
create trigger events_updated_at   before update on public.events   for each row execute function private.set_updated_at();

-- Création automatique du profil. Le rôle n'est JAMAIS lu depuis les
-- métadonnées fournies par le client : tout nouveau compte est chef de projet.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, first_name, last_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'first_name', ''), 80),
    left(coalesce(new.raw_user_meta_data ->> 'last_name', ''), 80)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.sync_user_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end;
$$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function private.sync_user_email();

-- Défense en profondeur contre l'escalade de privilèges : un utilisateur
-- connecté (rôle Postgres "authenticated") ne peut jamais modifier role,
-- is_active ou email d'un profil. Seuls service_role (Edge Function vérifiée)
-- et postgres le peuvent.
create or replace function private.protect_profile_privileges()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.role is distinct from old.role
    or new.is_active is distinct from old.is_active
    or new.email is distinct from old.email
    or new.id is distinct from old.id) then
    raise exception 'Modification non autorisée des privilèges du profil' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger profiles_protect_privileges before update on public.profiles
  for each row execute function private.protect_profile_privileges();

-- Projets : un chef de projet ne modifie que les champs autorisés.
-- SECURITY INVOKER volontaire : current_user doit refléter l'appelant réel
-- ("authenticated" via l'API, propriétaire lors du recalcul par trigger).
create or replace function private.guard_project_write()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null then new.created_by := (select auth.uid()); end if;
  elsif current_user in ('authenticated', 'anon') and not private.is_facilitator() then
    if new.name is distinct from old.name
       or new.slug is distinct from old.slug
       or new.category is distinct from old.category
       or new.color is distinct from old.color
       or new.start_date is distinct from old.start_date
       or new.end_date is distinct from old.end_date
       or new.archived_at is distinct from old.archived_at
       or new.created_by is distinct from old.created_by then
      raise exception 'Seul un facilitateur peut modifier ces informations du projet' using errcode = '42501';
    end if;
  end if;
  -- En mode automatique, la progression est toujours dérivée des tâches.
  if new.progress_mode = 'auto' and tg_op = 'UPDATE' then
    new.progress := private.compute_progress(new.id);
  end if;
  return new;
end;
$$;
create trigger projects_guard before insert or update on public.projects
  for each row execute function private.guard_project_write();

-- Un chef de projet ne peut être "lead" que d'un seul projet actif.
create or replace function private.enforce_single_active_lead()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.project_role = 'lead' and exists (
    select 1 from public.project_members m
    join public.projects p on p.id = m.project_id
    join public.profiles pr on pr.id = m.user_id
    where m.user_id = new.user_id
      and m.project_role = 'lead'
      and m.id <> new.id
      and p.archived_at is null
      and pr.role = 'project_lead'
  ) then
    raise exception 'Ce chef de projet est déjà associé à un projet actif' using errcode = '23505';
  end if;
  return new;
end;
$$;
create trigger project_members_single_lead before insert or update on public.project_members
  for each row execute function private.enforce_single_active_lead();

-- Désarchiver un projet ne doit pas contourner la contrainte ci-dessus.
create or replace function private.check_unarchive()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.archived_at is not null and new.archived_at is null and exists (
    select 1 from public.project_members m
    join public.profiles pr on pr.id = m.user_id and pr.role = 'project_lead'
    join public.project_members other on other.user_id = m.user_id and other.project_role = 'lead' and other.project_id <> new.id
    join public.projects op on op.id = other.project_id and op.archived_at is null
    where m.project_id = new.id and m.project_role = 'lead'
  ) then
    raise exception 'Un chef de projet de ce projet est déjà associé à un autre projet actif' using errcode = '23505';
  end if;
  return new;
end;
$$;
create trigger projects_check_unarchive before update of archived_at on public.projects
  for each row execute function private.check_unarchive();

-- Tâches : auteur forcé, completed_at, responsable autorisé sur le projet.
create or replace function private.guard_task_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and (select auth.uid()) is not null then
    new.created_by := (select auth.uid());
  elsif tg_op = 'UPDATE' then
    new.created_by := old.created_by;
  end if;

  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  elsif tg_op = 'UPDATE' then
    new.completed_at := old.completed_at;
  end if;

  if new.assigned_to is not null
     and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
     and not private.user_can_access_project(new.assigned_to, new.project_id) then
    raise exception 'Le responsable doit avoir accès au projet de la tâche' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger tasks_guard before insert or update on public.tasks
  for each row execute function private.guard_task_write();

create or replace function private.force_author()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    if tg_table_name = 'events' then
      new.created_by := case when tg_op = 'INSERT' then (select auth.uid()) else old.created_by end;
    elsif tg_table_name = 'documents' then
      new.uploaded_by := case when tg_op = 'INSERT' then (select auth.uid()) else old.uploaded_by end;
    elsif tg_table_name = 'kpi_values' then
      new.created_by := case when tg_op = 'INSERT' then (select auth.uid()) else old.created_by end;
    end if;
  end if;
  return new;
end;
$$;
create trigger events_author     before insert or update on public.events     for each row execute function private.force_author();
create trigger documents_author  before insert or update on public.documents  for each row execute function private.force_author();
create trigger kpi_values_author before insert or update on public.kpi_values for each row execute function private.force_author();

-- Recalcul de la progression (mode auto) quand les tâches changent.
create or replace function private.refresh_project_progress()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[];
begin
  v_ids := array_remove(array[
    case when tg_op <> 'INSERT' then old.project_id end,
    case when tg_op <> 'DELETE' then new.project_id end], null);
  update public.projects p
     set progress = private.compute_progress(p.id)
   where p.id = any (v_ids) and p.progress_mode = 'auto'
     and p.progress <> private.compute_progress(p.id);
  return null;
end;
$$;
create trigger tasks_refresh_progress after insert or update of status, project_id or delete on public.tasks
  for each row execute function private.refresh_project_progress();

-- Historique de progression (alimente la courbe "Avancement moyen").
create or replace function private.snapshot_progress()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.progress is distinct from old.progress then
    insert into public.project_progress_snapshots (project_id, progress) values (new.id, new.progress);
  end if;
  return null;
end;
$$;
create trigger projects_snapshot_progress after insert or update of progress on public.projects
  for each row execute function private.snapshot_progress();

-- ---------------------------------------------------------------------------
-- 3. Notifications
-- ---------------------------------------------------------------------------
create or replace function private.notify(
  p_user uuid, p_title text, p_message text, p_type text, p_link text, p_dedupe text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_prefs jsonb;
begin
  if p_user is null or p_user = (select auth.uid()) then return; end if;
  select notification_prefs into v_prefs from public.profiles where id = p_user and is_active;
  if not found then return; end if;
  if p_type <> 'invitation' and coalesce((v_prefs ->> p_type)::boolean,
       case p_type when 'new_task' then (v_prefs ->> 'task_assigned')::boolean else true end, true) = false then
    return;
  end if;
  insert into public.notifications (user_id, title, message, type, link, dedupe_key)
  values (p_user, p_title, p_message, p_type, p_link, p_dedupe)
  on conflict do nothing;
end;
$$;

create or replace function private.notify_task_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) then
    perform private.notify(new.assigned_to, 'Tâche assignée', new.title, 'task_assigned', '/tasks?task=' || new.id);
  end if;
  if tg_op = 'INSERT' and new.project_id is not null then
    for r in select user_id from public.project_members
             where project_id = new.project_id and project_role = 'lead'
               and user_id is distinct from new.assigned_to loop
      perform private.notify(r.user_id, 'Nouvelle tâche', new.title, 'new_task', '/tasks?task=' || new.id);
    end loop;
  end if;
  return null;
end;
$$;
create trigger tasks_notify after insert or update of assigned_to on public.tasks
  for each row execute function private.notify_task_change();

create or replace function private.notify_new_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_msg text;
begin
  v_msg := new.title || ' — ' || to_char(new.start_at at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI');
  for r in
    select user_id from public.project_members where new.project_id is not null and project_id = new.project_id
    union
    select id from public.profiles where role = 'facilitator' and is_active
  loop
    perform private.notify(r.user_id, 'Nouvel événement', v_msg, 'new_event', '/calendar?event=' || new.id);
  end loop;
  return null;
end;
$$;
create trigger events_notify after insert on public.events
  for each row execute function private.notify_new_event();

create or replace function private.notify_project_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.status is distinct from old.status or new.archived_at is distinct from old.archived_at then
    for r in
      select user_id from public.project_members where project_id = new.id
      union
      select id from public.profiles where role = 'facilitator' and is_active
    loop
      perform private.notify(r.user_id, 'Mise à jour de projet',
        new.name || ' : statut mis à jour', 'project_update', '/projects/' || new.id);
    end loop;
  end if;
  return null;
end;
$$;
create trigger projects_notify after update on public.projects
  for each row execute function private.notify_project_update();

-- Échéances proches / tâches en retard (idempotent grâce à dedupe_key).
create or replace function private.generate_deadline_notifications(p_only_user uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0; v_today date := (now() at time zone 'Europe/Paris')::date;
begin
  for r in
    select t.id, t.title, t.due_date, t.assigned_to
    from public.tasks t
    where t.status not in ('done', 'cancelled') and t.due_date is not null and t.assigned_to is not null
      and t.due_date <= v_today + 1
      and (p_only_user is null or t.assigned_to = p_only_user)
  loop
    if r.due_date < v_today then
      perform private.notify(r.assigned_to, 'Tâche en retard', r.title || ' (échéance ' || to_char(r.due_date, 'DD/MM') || ')',
        'overdue', '/tasks?task=' || r.id, 'overdue:' || r.id);
    else
      perform private.notify(r.assigned_to, 'Échéance proche', r.title || ' (échéance ' || to_char(r.due_date, 'DD/MM') || ')',
        'due_soon', '/tasks?task=' || r.id, 'due_soon:' || r.id || ':' || r.due_date);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function private.generate_deadline_notifications(uuid) from authenticated;

-- RPC exposée : ne génère que les notifications de l'appelant.
create or replace function public.refresh_my_deadline_notifications()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not private.is_active_user() then return 0; end if;
  -- notify() ignore l'appelant lui-même : on insère donc directement.
  insert into public.notifications (user_id, title, message, type, link, dedupe_key)
  select t.assigned_to,
         case when t.due_date < (now() at time zone 'Europe/Paris')::date then 'Tâche en retard' else 'Échéance proche' end,
         t.title || ' (échéance ' || to_char(t.due_date, 'DD/MM') || ')',
         case when t.due_date < (now() at time zone 'Europe/Paris')::date then 'overdue' else 'due_soon' end,
         '/tasks?task=' || t.id,
         case when t.due_date < (now() at time zone 'Europe/Paris')::date then 'overdue:' || t.id
              else 'due_soon:' || t.id || ':' || t.due_date end
  from public.tasks t
  join public.profiles p on p.id = t.assigned_to
  where t.assigned_to = v_uid and t.status not in ('done', 'cancelled') and t.due_date is not null
    and t.due_date <= (now() at time zone 'Europe/Paris')::date + 1
    and coalesce((p.notification_prefs ->> case when t.due_date < (now() at time zone 'Europe/Paris')::date then 'overdue' else 'due_soon' end)::boolean, true)
  on conflict do nothing;
  return 1;
end;
$$;
revoke execute on function public.refresh_my_deadline_notifications() from public, anon;
grant execute on function public.refresh_my_deadline_notifications() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Journal d'activité
-- ---------------------------------------------------------------------------
create or replace function private.log_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row record;
  v_project uuid; v_action text; v_entity text; v_summary text; v_entity_id uuid;
begin
  if tg_op = 'DELETE' then v_row := old; else v_row := new; end if;
  v_action := case tg_op when 'INSERT' then 'created' when 'DELETE' then 'deleted' else 'updated' end;
  case tg_table_name
    when 'projects' then
      v_entity := 'project'; v_project := v_row.id; v_entity_id := v_row.id; v_summary := v_row.name;
      if tg_op = 'DELETE' then return null; end if; -- cascade : plus de projet à rattacher
      if tg_op = 'UPDATE' then
        if new.status is distinct from old.status then v_action := 'status_changed';
        elsif new.progress is distinct from old.progress then v_action := 'progress_changed';
          v_summary := v_summary || ' : ' || old.progress || '% → ' || new.progress || '%';
        end if;
      end if;
    when 'tasks' then
      v_entity := 'task'; v_project := v_row.project_id; v_entity_id := v_row.id; v_summary := v_row.title;
      if tg_op = 'UPDATE' then
        if new.status = 'done' and old.status <> 'done' then v_action := 'completed';
        elsif new.status is distinct from old.status then v_action := 'status_changed';
        end if;
      end if;
    when 'events' then v_entity := 'event'; v_project := v_row.project_id; v_entity_id := v_row.id; v_summary := v_row.title;
    when 'documents' then
      v_entity := 'document'; v_project := v_row.project_id; v_entity_id := v_row.id; v_summary := v_row.name;
      if tg_op = 'INSERT' then v_action := 'uploaded'; end if;
    when 'project_members' then
      v_entity := 'member'; v_project := v_row.project_id; v_entity_id := v_row.user_id;
      v_action := case tg_op when 'INSERT' then 'member_added' when 'DELETE' then 'member_removed' else 'updated' end;
      select trim(first_name || ' ' || last_name) into v_summary from public.profiles where id = v_row.user_id;
    else return null;
  end case;

  if tg_op = 'DELETE' and v_project is not null
     and not exists (select 1 from public.projects where id = v_project) then
    return null;
  end if;

  insert into public.activity_logs (user_id, project_id, action, entity_type, entity_id, summary)
  values ((select auth.uid()), v_project, v_action, v_entity, v_entity_id, left(coalesce(v_summary, ''), 300));
  return null;
end;
$$;
create trigger projects_log  after insert or update on public.projects for each row execute function private.log_activity();
create trigger tasks_log     after insert or update or delete on public.tasks for each row execute function private.log_activity();
create trigger events_log    after insert or update or delete on public.events for each row execute function private.log_activity();
create trigger documents_log after insert or delete on public.documents for each row execute function private.log_activity();
create trigger members_log   after insert or delete on public.project_members for each row execute function private.log_activity();

-- ---------------------------------------------------------------------------
-- 5. Privilèges de base (anon n'a accès à rien)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.projects, public.project_members, public.tasks,
  public.events, public.kpi_definitions, public.kpi_values to authenticated;
grant insert, delete on public.documents to authenticated;
grant update (name) on public.documents to authenticated;
grant update (first_name, last_name, avatar_url, job_title, availability, theme, notification_prefs)
  on public.profiles to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;
-- activity_logs, project_progress_snapshots : écrits uniquement par triggers.

-- ---------------------------------------------------------------------------
-- 6. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles                   enable row level security;
alter table public.projects                   enable row level security;
alter table public.project_members            enable row level security;
alter table public.tasks                      enable row level security;
alter table public.events                     enable row level security;
alter table public.documents                  enable row level security;
alter table public.kpi_definitions            enable row level security;
alter table public.kpi_values                 enable row level security;
alter table public.notifications              enable row level security;
alter table public.activity_logs              enable row level security;
alter table public.project_progress_snapshots enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select private.is_facilitator())
  or (private.is_active_user() and (role = 'facilitator' or private.shares_project_with(id)))
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- projects
create policy projects_select on public.projects for select to authenticated
  using (private.can_access_project(id));
create policy projects_insert on public.projects for insert to authenticated
  with check ((select private.is_facilitator()));
create policy projects_update on public.projects for update to authenticated
  using (private.can_manage_project(id)) with check (private.can_manage_project(id));
create policy projects_delete on public.projects for delete to authenticated
  using ((select private.is_facilitator()));

-- project_members (attribution réservée aux facilitateurs)
create policy members_select on public.project_members for select to authenticated
  using (private.can_access_project(project_id));
create policy members_insert on public.project_members for insert to authenticated
  with check ((select private.is_facilitator()));
create policy members_update on public.project_members for update to authenticated
  using ((select private.is_facilitator())) with check ((select private.is_facilitator()));
create policy members_delete on public.project_members for delete to authenticated
  using ((select private.is_facilitator()));

-- tasks
create policy tasks_select on public.tasks for select to authenticated
  using (private.can_access_project(project_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (private.can_access_project(project_id));
create policy tasks_update on public.tasks for update to authenticated
  using (private.can_access_project(project_id)) with check (private.can_access_project(project_id));
create policy tasks_delete on public.tasks for delete to authenticated using (
  private.can_manage_project(project_id)
  or (created_by = (select auth.uid()) and private.can_access_project(project_id))
  or (project_id is null and (select private.is_facilitator()))
);

-- events
create policy events_select on public.events for select to authenticated
  using (private.can_access_project(project_id));
create policy events_insert on public.events for insert to authenticated
  with check (private.can_access_project(project_id));
create policy events_update on public.events for update to authenticated using (
  (select private.is_facilitator()) or (private.can_access_project(project_id)
    and (created_by = (select auth.uid()) or private.is_project_lead(project_id)))
) with check (private.can_access_project(project_id));
create policy events_delete on public.events for delete to authenticated using (
  (select private.is_facilitator()) or (private.can_access_project(project_id)
    and (created_by = (select auth.uid()) or private.is_project_lead(project_id)))
);

-- documents
create policy documents_select on public.documents for select to authenticated
  using (private.can_access_project(project_id));
create policy documents_insert on public.documents for insert to authenticated with check (
  private.can_access_project(project_id)
  and private.storage_project_id(storage_path) is not distinct from project_id
);
create policy documents_update on public.documents for update to authenticated
  using (private.can_manage_project(project_id) or uploaded_by = (select auth.uid()))
  with check (private.can_access_project(project_id));
create policy documents_delete on public.documents for delete to authenticated using (
  (select private.is_facilitator())
  or (private.can_access_project(project_id) and (uploaded_by = (select auth.uid()) or private.is_project_lead(project_id)))
);

-- KPI : définitions gérées par les facilitateurs, valeurs saisies par l'équipe projet
create policy kpi_def_select on public.kpi_definitions for select to authenticated
  using (private.can_access_project(project_id));
create policy kpi_def_write on public.kpi_definitions for all to authenticated
  using ((select private.is_facilitator())) with check ((select private.is_facilitator()));

create policy kpi_values_select on public.kpi_values for select to authenticated using (
  exists (select 1 from public.kpi_definitions d where d.id = kpi_id and private.can_access_project(d.project_id))
);
create policy kpi_values_insert on public.kpi_values for insert to authenticated with check (
  exists (select 1 from public.kpi_definitions d where d.id = kpi_id and private.can_access_project(d.project_id))
);
create policy kpi_values_update on public.kpi_values for update to authenticated using (
  (select private.is_facilitator()) or created_by = (select auth.uid())
) with check (
  exists (select 1 from public.kpi_definitions d where d.id = kpi_id and private.can_access_project(d.project_id))
);
create policy kpi_values_delete on public.kpi_values for delete to authenticated using (
  (select private.is_facilitator()) or created_by = (select auth.uid())
);

-- notifications : strictement personnelles
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- journal et historique : lecture selon l'accès au projet
create policy activity_select on public.activity_logs for select to authenticated
  using (private.can_access_project(project_id));
create policy snapshots_select on public.project_progress_snapshots for select to authenticated
  using (private.can_access_project(project_id));

-- ---------------------------------------------------------------------------
-- 6 bis. Durcissement : PostgreSQL accorde EXECUTE à PUBLIC par défaut.
-- Seules les fonctions d'autorisation utilisées dans les politiques restent
-- appelables par les utilisateurs ; notify(), génération d'alertes, triggers…
-- ne sont exécutables que par le propriétaire (triggers / pg_cron).
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.is_active_user(),
  private.is_facilitator(),
  private.is_project_member(uuid),
  private.is_project_lead(uuid),
  private.can_access_project(uuid),
  private.can_manage_project(uuid),
  private.shares_project_with(uuid),
  private.storage_project_id(text),
  private.compute_progress(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Realtime (compteur de notifications)
-- ---------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when others then
  raise notice 'Publication realtime non disponible : %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Tâche planifiée (pg_cron si disponible)
-- ---------------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('endostory-deadlines', '0 * * * *',
    $cron$select private.generate_deadline_notifications()$cron$);
exception when others then
  raise notice 'pg_cron indisponible, notifications d''échéance générées à la connexion : %', sqlerrm;
end $$;
