-- =============================================================================
-- Vefa Görev Takip — Şema (tablolar, constraint'ler, index'ler)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Kullanıcı profili (auth.users ile 1-1)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text unique not null,
  full_name   text,
  avatar_url  text,
  is_admin    boolean not null default false,
  status      text not null default 'pending'
              check (status in ('pending', 'active', 'disabled')),
  created_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Ekipler
-- -----------------------------------------------------------------------------
create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text unique not null,
  slug        text unique not null check (slug ~ '^[a-z0-9-]+$'),
  color       text not null,
  created_at  timestamptz not null default now()
);

create table public.team_members (
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        text not null default 'member' check (role in ('leader', 'member')),
  created_at  timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index team_members_user_id_idx on public.team_members (user_id);

-- -----------------------------------------------------------------------------
-- Etiketler (ekip bazlı)
-- -----------------------------------------------------------------------------
create table public.tags (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  name        text not null check (length(btrim(name)) > 0),
  color       text,
  created_at  timestamptz not null default now(),
  unique (team_id, name)
);

-- -----------------------------------------------------------------------------
-- Görevler
-- -----------------------------------------------------------------------------
create table public.tasks (
  id                  uuid primary key default gen_random_uuid(),
  team_id             uuid not null references public.teams (id),
  title               text not null check (length(btrim(title)) > 0),
  description         text,
  status              text not null default 'not_started'
                      check (status in ('not_started', 'in_progress', 'waiting', 'done')),
  waiting_note        text,
  blocked_by_task_id  uuid references public.tasks (id) on delete set null,
  due_date            date,
  week_start          date not null,
  position            double precision not null
                      default extract(epoch from clock_timestamp()),
  output_note         text,
  output_links        text[] not null default '{}',
  completed_at        timestamptz,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  -- Sprint haftası her zaman Pazartesi
  constraint tasks_week_start_monday
    check (extract(isodow from week_start) = 1),
  -- "Bekliyor" ise neyi beklediği yazılmalı
  constraint tasks_waiting_requires_note
    check (status <> 'waiting' or length(btrim(coalesce(waiting_note, ''))) > 0),
  -- "Tamamlandı" ise bir çıktı (not veya link) olmalı
  constraint tasks_done_requires_output
    check (
      status <> 'done'
      or length(btrim(coalesce(output_note, ''))) > 0
      or cardinality(output_links) > 0
    ),
  constraint tasks_not_blocked_by_self
    check (blocked_by_task_id is null or blocked_by_task_id <> id)
);
create index tasks_board_idx on public.tasks (team_id, week_start, status, position);
create index tasks_blocked_by_idx on public.tasks (blocked_by_task_id)
  where blocked_by_task_id is not null;
create index tasks_due_date_idx on public.tasks (due_date)
  where due_date is not null and status <> 'done';

create table public.task_assignees (
  task_id     uuid not null references public.tasks (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index task_assignees_user_id_idx on public.task_assignees (user_id);

create table public.task_tags (
  task_id     uuid not null references public.tasks (id) on delete cascade,
  tag_id      uuid not null references public.tags (id) on delete cascade,
  primary key (task_id, tag_id)
);
create index task_tags_tag_id_idx on public.task_tags (tag_id);

-- -----------------------------------------------------------------------------
-- Değişiklik geçmişi (yalnızca trigger'lar yazar)
-- team_id: görünürlük kontrolü için; 'deleted' olayında task_id null olur.
-- -----------------------------------------------------------------------------
create table public.task_events (
  id          bigint generated always as identity primary key,
  task_id     uuid references public.tasks (id) on delete cascade,
  team_id     uuid not null references public.teams (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null,
  event_type  text not null check (event_type in (
                'created', 'status_changed', 'assigned', 'unassigned',
                'edited', 'output_added', 'moved_week', 'deleted')),
  from_value  jsonb,
  to_value    jsonb,
  created_at  timestamptz not null default now()
);
create index task_events_task_idx on public.task_events (task_id, created_at);
create index task_events_team_idx on public.task_events (team_id, created_at);

-- -----------------------------------------------------------------------------
-- Uygulama içi bildirimler
-- -----------------------------------------------------------------------------
create table public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  task_id     uuid references public.tasks (id) on delete cascade,
  type        text not null check (type in ('assigned', 'due_soon', 'unblocked', 'completed')),
  message     text not null,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
