-- =============================================================================
-- Vefa Görev Takip — Row Level Security
-- Tüm yetki kontrolleri burada; arayüzdeki gizleme yalnızca kolaylık içindir.
-- Aktif olmayan (pending/disabled) kullanıcı yalnızca kendi profilini okuyabilir:
-- yardımcı fonksiyonların hepsi status = 'active' şartı içerir.
-- =============================================================================

alter table public.profiles       enable row level security;
alter table public.teams          enable row level security;
alter table public.team_members   enable row level security;
alter table public.tags           enable row level security;
alter table public.tasks          enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_tags      enable row level security;
alter table public.task_events    enable row level security;
alter table public.notifications  enable row level security;

-- Oturumsuz (anon) erişim yok
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_active());

-- Kendi adını/avatarını güncelleyebilir; is_admin/status/email değişikliklerini
-- profiles_guard_update trigger'ı yalnızca admin'e izin verir.
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

-- insert: yalnızca auth trigger'ı; delete: yok (devre dışı bırakma kullanılır)

-- -----------------------------------------------------------------------------
-- teams — okuma: admin + üyeler; yazma: admin
-- -----------------------------------------------------------------------------
create policy teams_select on public.teams
  for select to authenticated
  using (public.is_admin() or public.is_team_member(id));

create policy teams_admin_write on public.teams
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- team_members — okuma: admin + aynı ekibin üyeleri; yazma: admin
-- -----------------------------------------------------------------------------
create policy team_members_select on public.team_members
  for select to authenticated
  using (public.is_admin() or public.is_team_member(team_id));

create policy team_members_admin_write on public.team_members
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- tags — okuma: ekip üyeleri; yazma: admin + o ekibin lideri
-- -----------------------------------------------------------------------------
create policy tags_select on public.tags
  for select to authenticated
  using (public.is_admin() or public.is_team_member(team_id));

create policy tags_insert on public.tags
  for insert to authenticated
  with check (public.is_admin() or public.is_team_leader(team_id));

create policy tags_update on public.tags
  for update to authenticated
  using (public.is_admin() or public.is_team_leader(team_id))
  with check (public.is_admin() or public.is_team_leader(team_id));

create policy tags_delete on public.tags
  for delete to authenticated
  using (public.is_admin() or public.is_team_leader(team_id));

-- -----------------------------------------------------------------------------
-- tasks
-- -----------------------------------------------------------------------------
create policy tasks_select on public.tasks
  for select to authenticated
  using (public.is_admin() or public.is_team_member(team_id));

create policy tasks_insert on public.tasks
  for insert to authenticated
  with check (public.is_admin() or public.is_team_leader(team_id));

-- Atanan üyeler de satırı güncelleyebilir; hangi alanları değiştirebilecekleri
-- tasks_guard_update trigger'ında kısıtlanır.
create policy tasks_update on public.tasks
  for update to authenticated
  using (public.is_admin() or public.is_team_leader(team_id) or public.is_assignee(id))
  with check (public.is_admin() or public.is_team_leader(team_id) or public.is_assignee(id));

create policy tasks_delete on public.tasks
  for delete to authenticated
  using (public.is_admin() or public.is_team_leader(team_id));

-- -----------------------------------------------------------------------------
-- task_assignees / task_tags — okuma: görevi görebilen; yazma: admin + lider
-- -----------------------------------------------------------------------------
create policy task_assignees_select on public.task_assignees
  for select to authenticated
  using (public.can_see_task(task_id));

create policy task_assignees_insert on public.task_assignees
  for insert to authenticated
  with check (public.can_manage_task(task_id));

create policy task_assignees_delete on public.task_assignees
  for delete to authenticated
  using (public.can_manage_task(task_id));

create policy task_tags_select on public.task_tags
  for select to authenticated
  using (public.can_see_task(task_id));

create policy task_tags_insert on public.task_tags
  for insert to authenticated
  with check (public.can_manage_task(task_id));

create policy task_tags_delete on public.task_tags
  for delete to authenticated
  using (public.can_manage_task(task_id));

-- -----------------------------------------------------------------------------
-- task_events — okuma: görevin ekibini görebilen; yazma: yalnızca trigger'lar
-- -----------------------------------------------------------------------------
create policy task_events_select on public.task_events
  for select to authenticated
  using (public.is_admin() or public.is_team_member(team_id));

revoke insert, update, delete on public.task_events from authenticated;

-- -----------------------------------------------------------------------------
-- notifications — kullanıcı yalnızca kendi bildirimini okur / okundu işaretler
-- -----------------------------------------------------------------------------
create policy notifications_select on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()) and public.is_active());

create policy notifications_update on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()) and public.is_active())
  with check (user_id = (select auth.uid()));

-- Yalnızca read_at güncellenebilir; ekleme trigger'larla yapılır.
revoke insert, update, delete on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
