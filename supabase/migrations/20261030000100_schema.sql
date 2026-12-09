-- =============================================================================
-- EndoStory Hub — Schéma métier
-- =============================================================================
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- profiles : 1 ligne par compte auth.users
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  first_name    text not null default '' check (char_length(first_name) <= 80),
  last_name     text not null default '' check (char_length(last_name) <= 80),
  email         text not null,
  avatar_url    text,
  job_title     text check (char_length(job_title) <= 120),
  role          text not null default 'project_lead'
                check (role in ('facilitator', 'project_lead')),
  availability  text not null default 'available'
                check (availability in ('available', 'busy', 'meeting', 'focus', 'away')),
  theme         text not null default 'system' check (theme in ('light', 'dark', 'system')),
  notification_prefs jsonb not null default
                '{"task_assigned": true, "due_soon": true, "overdue": true, "new_event": true, "project_update": true}'::jsonb,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 120),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description   text not null default '' check (char_length(description) <= 4000),
  category      text not null default '' check (char_length(category) <= 120),
  objectives    text not null default '' check (char_length(objectives) <= 4000),
  status        text not null default 'to_initialize'
                check (status in ('to_initialize', 'in_progress', 'ahead', 'at_risk', 'late', 'done')),
  progress      smallint not null default 0 check (progress between 0 and 100),
  progress_mode text not null default 'auto' check (progress_mode in ('auto', 'manual')),
  color         text not null default '#56007D' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  start_date    date,
  end_date      date,
  archived_at   timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint projects_dates_chk check (end_date is null or start_date is null or end_date >= start_date)
);
create index projects_status_idx on public.projects (status) where archived_at is null;

-- ---------------------------------------------------------------------------
-- project_members
-- ---------------------------------------------------------------------------
create table public.project_members (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  project_role  text not null default 'lead' check (project_role in ('lead', 'member')),
  created_at    timestamptz not null default now(),
  unique (project_id, user_id)
);
create index project_members_user_idx on public.project_members (user_id);

-- ---------------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid references public.projects (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 200),
  description   text not null default '' check (char_length(description) <= 4000),
  assigned_to   uuid references public.profiles (id) on delete set null,
  created_by    uuid references public.profiles (id) on delete set null,
  priority      text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status        text not null default 'todo'
                check (status in ('todo', 'in_progress', 'waiting', 'done', 'cancelled')),
  position      double precision not null default 0,
  start_date    date,
  due_date      date,
  due_time      time,
  time_spent_hours numeric(6, 2) not null default 0 check (time_spent_hours >= 0 and time_spent_hours <= 9999),
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint tasks_dates_chk check (due_date is null or start_date is null or due_date >= start_date)
);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_assigned_idx on public.tasks (assigned_to);
create index tasks_due_idx on public.tasks (due_date) where status not in ('done', 'cancelled');
create index tasks_status_idx on public.tasks (status);

-- ---------------------------------------------------------------------------
-- events
-- ---------------------------------------------------------------------------
create table public.events (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid references public.projects (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 200),
  description   text not null default '' check (char_length(description) <= 4000),
  type          text not null default 'meeting'
                check (type in ('meeting', 'workshop', 'training', 'deadline', 'event', 'defense', 'other')),
  start_at      timestamptz not null,
  end_at        timestamptz,
  location      text check (char_length(location) <= 500),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint events_dates_chk check (end_at is null or end_at >= start_at)
);
create index events_project_idx on public.events (project_id);
create index events_start_idx on public.events (start_at);

-- ---------------------------------------------------------------------------
-- documents (métadonnées ; le fichier vit dans Storage bucket "documents")
-- ---------------------------------------------------------------------------
create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid references public.projects (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 255),
  storage_path  text not null unique,
  file_type     text not null default 'other'
                check (file_type in ('pdf', 'image', 'office', 'spreadsheet', 'presentation', 'archive', 'other')),
  mime_type     text,
  file_size     bigint not null default 0 check (file_size >= 0 and file_size <= 52428800),
  uploaded_by   uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index documents_project_idx on public.documents (project_id);

-- ---------------------------------------------------------------------------
-- KPI
-- ---------------------------------------------------------------------------
create table public.kpi_definitions (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 120),
  unit          text not null default '' check (char_length(unit) <= 30),
  target_value  numeric check (target_value is null or target_value >= 0),
  created_at    timestamptz not null default now(),
  unique (project_id, name)
);

create table public.kpi_values (
  id            uuid primary key default gen_random_uuid(),
  kpi_id        uuid not null references public.kpi_definitions (id) on delete cascade,
  value         numeric not null,
  recorded_at   date not null default current_date,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index kpi_values_kpi_idx on public.kpi_values (kpi_id, recorded_at desc);

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  title         text not null,
  message       text not null default '',
  type          text not null check (type in
                  ('new_task', 'task_assigned', 'due_soon', 'overdue', 'new_event', 'invitation', 'project_update')),
  link          text,
  is_read       boolean not null default false,
  dedupe_key    text,
  created_at    timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

-- ---------------------------------------------------------------------------
-- activity_logs + historique de progression (pour la courbe d'avancement)
-- ---------------------------------------------------------------------------
create table public.activity_logs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.profiles (id) on delete set null,
  project_id    uuid references public.projects (id) on delete cascade,
  action        text not null check (action in ('created', 'updated', 'deleted', 'completed', 'status_changed', 'progress_changed', 'uploaded', 'member_added', 'member_removed')),
  entity_type   text not null check (entity_type in ('project', 'task', 'event', 'document', 'member', 'kpi')),
  entity_id     uuid,
  summary       text not null default '',
  created_at    timestamptz not null default now()
);
create index activity_logs_project_idx on public.activity_logs (project_id, created_at desc);

create table public.project_progress_snapshots (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  progress      smallint not null check (progress between 0 and 100),
  recorded_at   timestamptz not null default now()
);
create index progress_snapshots_idx on public.project_progress_snapshots (project_id, recorded_at);
