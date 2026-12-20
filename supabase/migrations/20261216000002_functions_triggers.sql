-- =============================================================================
-- Vefa Görev Takip — Yardımcı fonksiyonlar ve trigger'lar
-- Tüm fonksiyonlar `search_path = ''` ile tam nitelikli isim kullanır.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Yetki yardımcıları (RLS politikalarında kullanılır)
-- security definer: RLS'e takılmadan (ve özyinelemeye girmeden) okurlar.
-- -----------------------------------------------------------------------------

create or replace function public.is_active()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.status = 'active'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.status = 'active' and p.is_admin
  );
$$;

create or replace function public.is_team_member(p_team_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.team_members tm
    join public.profiles p on p.id = tm.user_id
    where tm.team_id = p_team_id
      and tm.user_id = (select auth.uid())
      and p.status = 'active'
  );
$$;

create or replace function public.is_team_leader(p_team_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.team_members tm
    join public.profiles p on p.id = tm.user_id
    where tm.team_id = p_team_id
      and tm.user_id = (select auth.uid())
      and tm.role = 'leader'
      and p.status = 'active'
  );
$$;

create or replace function public.is_assignee(p_task_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.task_assignees ta
    join public.profiles p on p.id = ta.user_id
    where ta.task_id = p_task_id
      and ta.user_id = (select auth.uid())
      and p.status = 'active'
  );
$$;

-- Görevin ekibi (alt tablolardaki politikalar için)
create or replace function public.task_team_id(p_task_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select t.team_id from public.tasks t where t.id = p_task_id;
$$;

create or replace function public.can_see_task(p_task_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or public.is_team_member(public.task_team_id(p_task_id));
$$;

create or replace function public.can_manage_task(p_task_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or public.is_team_leader(public.task_team_id(p_task_id));
$$;

-- -----------------------------------------------------------------------------
-- Yeni kullanıcı → profiles (status = 'pending')
-- İlk admin (INITIAL_ADMIN_EMAIL) uygulama tarafında, OAuth callback'inde
-- service role ile yükseltilir (lib/auth.ts > promoteInitialAdmin).
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- profiles: is_admin / status / email yalnızca admin tarafından değiştirilebilir
-- -----------------------------------------------------------------------------
create or replace function public.profiles_guard_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- auth.uid() yoksa sunucu tarafı (service role / migration / seed)
  if (select auth.uid()) is null or public.is_admin() then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.is_admin is distinct from old.is_admin
     or new.status is distinct from old.status
     or new.created_at is distinct from old.created_at then
    raise exception 'Bu alanları yalnızca kaptan değiştirebilir'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_10_guard
  before update on public.profiles
  for each row execute function public.profiles_guard_update();

-- -----------------------------------------------------------------------------
-- tasks: oluşturma, alan kısıtlaması, completed_at, updated_at
-- -----------------------------------------------------------------------------

create or replace function public.tasks_before_insert()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    new.created_by := (select auth.uid());
  end if;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

create trigger tasks_10_before_insert
  before insert on public.tasks
  for each row execute function public.tasks_before_insert();

-- Admin ve (eski + yeni) ekibin lideri her alanı değiştirebilir.
-- Atanan üye yalnızca aşağıdaki alanları değiştirebilir.
create or replace function public.tasks_guard_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  member_fields constant text[] := array[
    'status', 'waiting_note', 'blocked_by_task_id',
    'output_note', 'output_links', 'position',
    'completed_at', 'updated_at'   -- trigger'lar tarafından set edilir
  ];
begin
  -- Sunucu tarafı işlemler ve iç içe trigger/FK eylemleri
  -- (ör. bağlı görev silinince blocked_by_task_id'nin null'lanması)
  if (select auth.uid()) is null or pg_trigger_depth() > 1 then
    return new;
  end if;

  if public.is_admin()
     or (public.is_team_leader(old.team_id) and public.is_team_leader(new.team_id)) then
    return new;
  end if;

  if not public.is_assignee(old.id) then
    raise exception 'Bu görevi yalnızca atanan kişiler, ekip lideri veya kaptan güncelleyebilir'
      using errcode = '42501';
  end if;

  if (to_jsonb(new) - member_fields) is distinct from (to_jsonb(old) - member_fields) then
    raise exception 'Üyeler yalnızca durum, bekleme notu, çıktı ve sıralamayı değiştirebilir'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger tasks_10_guard_update
  before update on public.tasks
  for each row execute function public.tasks_guard_update();

create or replace function public.tasks_set_derived()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- completed_at elle set edilemez: done'a girişte now(), done'da kalırken korunur,
  -- done'dan çıkınca null.
  if new.status <> 'done' then
    new.completed_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'done' then
    new.completed_at := coalesce(old.completed_at, now());
  else
    new.completed_at := now();
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger tasks_20_set_derived
  before insert or update on public.tasks
  for each row execute function public.tasks_set_derived();

-- Ekip değişince artık geçersiz olan etiket ve atamaları temizle
create or replace function public.tasks_after_team_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.task_tags tt
  using public.tags tg
  where tt.task_id = new.id and tg.id = tt.tag_id and tg.team_id <> new.team_id;

  delete from public.task_assignees ta
  where ta.task_id = new.id
    and not exists (
      select 1 from public.team_members tm
      where tm.team_id = new.team_id and tm.user_id = ta.user_id
    );
  return null;
end;
$$;

create trigger tasks_50_after_team_change
  after update of team_id on public.tasks
  for each row
  when (old.team_id is distinct from new.team_id)
  execute function public.tasks_after_team_change();

-- -----------------------------------------------------------------------------
-- task_assignees: atanan kişi görevin ekibinin üyesi olmalı
-- -----------------------------------------------------------------------------
create or replace function public.task_assignees_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.tasks t
    join public.team_members tm on tm.team_id = t.team_id
    where t.id = new.task_id and tm.user_id = new.user_id
  ) then
    raise exception 'Atanan kişi görevin ekibinin üyesi olmalı'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger task_assignees_10_check
  before insert or update on public.task_assignees
  for each row execute function public.task_assignees_check();

-- -----------------------------------------------------------------------------
-- task_tags: etiket görevin ekibine ait olmalı
-- -----------------------------------------------------------------------------
create or replace function public.task_tags_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.tasks t
    join public.tags tg on tg.team_id = t.team_id
    where t.id = new.task_id and tg.id = new.tag_id
  ) then
    raise exception 'Etiket görevin ekibine ait olmalı'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger task_tags_10_check
  before insert or update on public.task_tags
  for each row execute function public.task_tags_check();

-- -----------------------------------------------------------------------------
-- Değişiklik geçmişi (task_events)
-- -----------------------------------------------------------------------------
create or replace function public.tasks_log_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_old jsonb;
  v_new jsonb;
  v_from jsonb := '{}'::jsonb;
  v_to jsonb := '{}'::jsonb;
  f text;
  edit_fields constant text[] := array[
    'title', 'description', 'due_date', 'team_id', 'blocked_by_task_id'
  ];
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (task_id, team_id, actor_id, event_type, to_value)
    values (new.id, new.team_id, v_actor, 'created', jsonb_build_object(
      'title', new.title, 'status', new.status, 'week_start', new.week_start));
    return null;
  end if;

  if tg_op = 'DELETE' then
    -- Görev silindiğinde kendi olayları da silinir (cascade); silme kaydı
    -- task_id olmadan, ekip bazında tutulur.
    insert into public.task_events (task_id, team_id, actor_id, event_type, from_value)
    values (null, old.team_id, v_actor, 'deleted', jsonb_build_object(
      'task_id', old.id, 'title', old.title, 'status', old.status));
    return null;
  end if;

  -- UPDATE
  v_old := to_jsonb(old);
  v_new := to_jsonb(new);

  if new.status is distinct from old.status then
    insert into public.task_events (task_id, team_id, actor_id, event_type, from_value, to_value)
    values (new.id, new.team_id, v_actor, 'status_changed',
      jsonb_build_object('status', old.status, 'waiting_note', old.waiting_note),
      jsonb_build_object('status', new.status, 'waiting_note', new.waiting_note));
  end if;

  if new.week_start is distinct from old.week_start then
    insert into public.task_events (task_id, team_id, actor_id, event_type, from_value, to_value)
    values (new.id, new.team_id, v_actor, 'moved_week',
      jsonb_build_object('week_start', old.week_start),
      jsonb_build_object('week_start', new.week_start));
  end if;

  if new.output_note is distinct from old.output_note
     or new.output_links is distinct from old.output_links then
    insert into public.task_events (task_id, team_id, actor_id, event_type, from_value, to_value)
    values (new.id, new.team_id, v_actor, 'output_added',
      jsonb_build_object('output_note', old.output_note, 'output_links', old.output_links),
      jsonb_build_object('output_note', new.output_note, 'output_links', new.output_links));
  end if;

  foreach f in array edit_fields loop
    if (v_old -> f) is distinct from (v_new -> f) then
      v_from := v_from || jsonb_build_object(f, v_old -> f);
      v_to := v_to || jsonb_build_object(f, v_new -> f);
    end if;
  end loop;

  -- Durum aynı kalırken bekleme notu düzenlendiyse
  if new.status = old.status and new.waiting_note is distinct from old.waiting_note then
    v_from := v_from || jsonb_build_object('waiting_note', old.waiting_note);
    v_to := v_to || jsonb_build_object('waiting_note', new.waiting_note);
  end if;

  if v_to <> '{}'::jsonb then
    insert into public.task_events (task_id, team_id, actor_id, event_type, from_value, to_value)
    values (new.id, new.team_id, v_actor, 'edited', v_from, v_to);
  end if;

  return null;
end;
$$;

create trigger tasks_90_log_event
  after insert or update or delete on public.tasks
  for each row execute function public.tasks_log_event();

create or replace function public.task_assignees_log_event()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_team_id uuid;
begin
  if tg_op = 'INSERT' then
    select t.team_id into v_team_id from public.tasks t where t.id = new.task_id;
    insert into public.task_events (task_id, team_id, actor_id, event_type, to_value)
    values (new.task_id, v_team_id, (select auth.uid()), 'assigned',
      jsonb_build_object('user_id', new.user_id));
  else
    select t.team_id into v_team_id from public.tasks t where t.id = old.task_id;
    -- Görev silinirken (cascade) ayrıca 'unassigned' yazma
    if v_team_id is null then
      return null;
    end if;
    insert into public.task_events (task_id, team_id, actor_id, event_type, from_value)
    values (old.task_id, v_team_id, (select auth.uid()), 'unassigned',
      jsonb_build_object('user_id', old.user_id));
  end if;
  return null;
end;
$$;

create trigger task_assignees_90_log_event
  after insert or delete on public.task_assignees
  for each row execute function public.task_assignees_log_event();
