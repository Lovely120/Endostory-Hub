-- =============================================================================
-- Tests de sécurité (pgTAP) — exécuter avec : npx supabase test db
-- Simule des appels API directs avec le JWT de chaque utilisateur pour vérifier
-- que les restrictions sont appliquées CÔTÉ BASE, indépendamment du frontend.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

-- ---------- Fixtures (en tant que postgres) ----------
create temp table ids (k text primary key, v uuid) on commit drop;
grant all on ids to authenticated;
insert into ids values
  ('fac',   '11111111-1111-1111-1111-111111111111'),
  ('leadA', '22222222-2222-2222-2222-222222222222'),
  ('leadB', '33333333-3333-3333-3333-333333333333'),
  ('pA', (select id from public.projects where slug = 'endopulse')),
  ('pB', (select id from public.projects where slug = 'endocom')),
  ('pC', (select id from public.projects where slug = 'inca'));

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'fac@test.local', '{"first_name":"Fac","role":"facilitator"}'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'leada@test.local', '{"first_name":"LeadA","role":"facilitator"}'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'leadb@test.local', '{"first_name":"LeadB"}');

select is(
  (select role from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'project_lead',
  'Un rôle fourni dans les métadonnées d''inscription est ignoré (pas d''auto-attribution facilitateur)');

update public.profiles set role = 'facilitator' where id = '11111111-1111-1111-1111-111111111111';
insert into public.project_members (project_id, user_id, project_role)
values ((select v from ids where k = 'pA'), '22222222-2222-2222-2222-222222222222', 'lead'),
       ((select v from ids where k = 'pB'), '33333333-3333-3333-3333-333333333333', 'lead');

select throws_ok(
  $$insert into public.project_members (project_id, user_id, project_role)
    values ((select v from ids where k = 'pC'), '22222222-2222-2222-2222-222222222222', 'lead')$$,
  '23505', null, 'Un chef de projet ne peut pas être lead de deux projets actifs');

create function pg_temp.login(p_user text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select v from ids where k = p_user), 'role', 'authenticated')::text, true);
end $$;
create function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- =================== Chef de projet A ===================
select pg_temp.login('leadA');

select is((select count(*)::int from public.projects), 1, 'Lead A ne voit que son projet');
select is((select count(*)::int from public.projects where id = (select v from ids where k = 'pB')), 0,
  'Lead A ne peut pas lire un autre projet même en ciblant son id (URL/API)');

update public.projects set description = 'piratage' where id = (select v from ids where k = 'pB');
select pg_temp.logout();
select isnt((select description from public.projects where slug = 'endocom'), 'piratage', 'Lead A ne peut pas modifier un autre projet');
select pg_temp.login('leadA');

select throws_ok(
  $$insert into public.tasks (project_id, title) values ((select v from ids where k = 'pB'), 'intrusion')$$,
  '42501', null, 'Lead A ne peut pas créer de tâche dans un autre projet');
select throws_ok(
  $$insert into public.tasks (project_id, title) values (null, 'tâche globale')$$,
  '42501', null, 'Lead A ne peut pas créer de tâche hors projet (réservé facilitateur)');
select lives_ok(
  $$insert into public.tasks (project_id, title, created_by) values ((select v from ids where k = 'pA'), 'Tâche 1', '33333333-3333-3333-3333-333333333333')$$,
  'Lead A peut créer une tâche dans son projet');
select is((select created_by from public.tasks where title = 'Tâche 1'), '22222222-2222-2222-2222-222222222222'::uuid,
  'L''auteur d''une tâche est forcé à l''utilisateur connecté (pas d''usurpation)');
select throws_ok(
  $$insert into public.tasks (project_id, title, assigned_to) values ((select v from ids where k = 'pA'), 'x', '33333333-3333-3333-3333-333333333333')$$,
  '42501', null, 'Impossible d''assigner une tâche à quelqu''un qui n''a pas accès au projet');
select lives_ok(
  $$insert into public.tasks (project_id, title, status) values ((select v from ids where k = 'pA'), 'Tâche 2', 'done'),
                                                                   ((select v from ids where k = 'pA'), 'Tâche 3', 'cancelled')$$,
  'Lead A peut créer plusieurs tâches');
select is((select progress::int from public.projects where id = (select v from ids where k = 'pA')), 50,
  'Progression auto = 1 terminée / 2 comptées (annulée exclue) = 50 %');
select ok((select completed_at from public.tasks where title = 'Tâche 2') is not null, 'completed_at renseigné à la complétion');

select throws_ok(
  $$update public.tasks set project_id = (select v from ids where k = 'pB') where title = 'Tâche 1'$$,
  '42501', null, 'Lead A ne peut pas déplacer une tâche vers un autre projet');

select lives_ok(
  $$insert into public.events (project_id, title, start_at) values ((select v from ids where k = 'pA'), 'Réunion A', now() + interval '1 day')$$,
  'Lead A peut créer un événement de son projet');
select throws_ok(
  $$insert into public.events (project_id, title, start_at) values ((select v from ids where k = 'pB'), 'Réunion B', now())$$,
  '42501', null, 'Lead A ne peut pas créer d''événement pour un autre projet');

select throws_ok(
  $$update public.projects set name = 'Renommé' where id = (select v from ids where k = 'pA')$$,
  '42501', null, 'Lead A ne peut pas renommer son projet (champ réservé facilitateur)');
select lives_ok(
  $$update public.projects set progress_mode = 'manual', progress = 65, status = 'in_progress' where id = (select v from ids where k = 'pA')$$,
  'Lead A peut mettre à jour l''avancement et le statut de son projet');
delete from public.projects where id = (select v from ids where k = 'pA');
select pg_temp.logout();
select is((select count(*)::int from public.projects where slug = 'endopulse'), 1, 'Le DELETE de projet par un lead est sans effet');
select pg_temp.login('leadA');

select throws_ok(
  $$update public.profiles set role = 'facilitator' where id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'Lead A ne peut pas s''attribuer le rôle facilitateur');
select throws_ok(
  $$update public.profiles set is_active = true where id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'Lead A ne peut pas modifier is_active');
select lives_ok(
  $$update public.profiles set first_name = 'Alice', availability = 'focus' where id = '22222222-2222-2222-2222-222222222222'$$,
  'Lead A peut modifier son prénom et sa disponibilité');

select throws_ok(
  $$insert into public.project_members (project_id, user_id, project_role) values ((select v from ids where k = 'pB'), '22222222-2222-2222-2222-222222222222', 'member')$$,
  '42501', null, 'Lead A ne peut pas s''ajouter à un autre projet');
select throws_ok(
  $$select private.notify('33333333-3333-3333-3333-333333333333', 'spam', 'spam', 'invitation', null)$$,
  '42501', null, 'Lead A ne peut pas appeler les fonctions internes (notify)');
select throws_ok(
  $$select private.generate_deadline_notifications()$$,
  '42501', null, 'Lead A ne peut pas exécuter la génération globale des notifications');
select throws_ok(
  $$insert into public.notifications (user_id, title, type) values ('33333333-3333-3333-3333-333333333333', 'spam', 'invitation')$$,
  '42501', null, 'Lead A ne peut pas créer de notification pour autrui');
select throws_ok(
  $$insert into public.activity_logs (action, entity_type) values ('created', 'task')$$,
  '42501', null, 'Le journal d''activité n''est pas falsifiable');
select throws_ok(
  $$insert into public.kpi_definitions (project_id, name) values ((select v from ids where k = 'pA'), 'KPI pirate')$$,
  '42501', null, 'Lead A ne peut pas définir de KPI (réservé facilitateur)');

select is((select count(*)::int from public.profiles where id = '33333333-3333-3333-3333-333333333333'), 0,
  'Lead A ne voit pas le profil du lead d''un autre projet');
select is((select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 1,
  'Lead A voit les facilitateurs');

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id) values ('documents', (select v from ids where k = 'pB') || '/x.pdf', '22222222-2222-2222-2222-222222222222')$$,
  '42501', null, 'Lead A ne peut pas déposer de fichier dans le dossier d''un autre projet');
select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner_id) values ('documents', (select v from ids where k = 'pA') || '/ok.pdf', '22222222-2222-2222-2222-222222222222')$$,
  'Lead A peut déposer un fichier dans son projet');
select pg_temp.logout();
-- =================== Chef de projet B ===================
select pg_temp.login('leadB');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 0,
  'Lead B ne voit pas les fichiers du projet A');
select is((select count(*)::int from public.tasks), 0, 'Lead B ne voit aucune tâche du projet A');
select is((select count(*)::int from public.events), 0, 'Lead B ne voit aucun événement du projet A');
select is((select count(*)::int from public.activity_logs where project_id = (select v from ids where k = 'pA')), 0,
  'Lead B ne voit pas l''historique du projet A');
select pg_temp.logout();

-- =================== Facilitateur ===================
select pg_temp.login('fac');
select is((select count(*)::int from public.projects), 6, 'Le facilitateur voit les 6 projets');
select is((select count(*)::int from public.tasks), 3, 'Le facilitateur voit toutes les tâches');
select lives_ok(
  $$insert into public.projects (name, slug) values ('Nouveau projet', 'nouveau-projet')$$,
  'Le facilitateur peut créer un projet');
select lives_ok(
  $$insert into public.kpi_definitions (project_id, name, unit) values ((select v from ids where k = 'pA'), 'Utilisatrices inscrites', 'utilisatrices')$$,
  'Le facilitateur peut définir un KPI');
select is((select count(*)::int from public.notifications where user_id = '22222222-2222-2222-2222-222222222222'), 0,
  'Le facilitateur ne lit pas les notifications d''autrui');
select throws_ok(
  $$update public.profiles set role = 'facilitator' where id = '33333333-3333-3333-3333-333333333333'$$,
  '42501', null, 'Même un facilitateur ne change pas un rôle via l''API directe (Edge Function obligatoire)');
select pg_temp.logout();

select * from finish();
rollback;
