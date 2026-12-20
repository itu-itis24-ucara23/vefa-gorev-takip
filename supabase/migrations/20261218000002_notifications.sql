-- =============================================================================
-- Vefa Görev Takip — Uygulama içi bildirimler
--   * atanma, Bekliyor'dan çıkma, bağlı görevin tamamlanması, görev tamamlanması:
--     Postgres trigger'ları
--   * teslime 24 saat kala: pg_cron ile her gün 09:00 (İstanbul) çalışan fonksiyon
-- Kullanıcının kendi eylemi kendisine bildirim üretmez.
-- =============================================================================

create extension if not exists pg_cron with schema pg_catalog;

-- "Teslim yaklaşıyor" bildirimi aynı görev + kişi için yalnızca bir kez üretilir.
create unique index notifications_due_soon_once
  on public.notifications (task_id, user_id)
  where type = 'due_soon';

-- Realtime: zil anında güncellensin (olaylar RLS ile süzülür: herkes yalnızca kendini görür).
alter publication supabase_realtime add table public.notifications;

-- -----------------------------------------------------------------------------
-- Yardımcılar
-- -----------------------------------------------------------------------------

-- Ekrandaki adla aynı: ad soyad, yoksa e-postanın @ öncesi.
create or replace function public.profile_display_name(p_user_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(nullif(trim(p.full_name), ''), split_part(p.email, '@', 1))
  from public.profiles p
  where p.id = p_user_id;
$$;

-- Bildirim ekler; eylemi yapan kişinin kendisine ve aktif olmayan kullanıcılara yazmaz.
create or replace function public.notify_user(
  p_user_id uuid, p_task_id uuid, p_type text, p_message text
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, task_id, type, message)
  select p_user_id, p_task_id, p_type, p_message
  where p_user_id is distinct from (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = p_user_id and p.status = 'active'
    );
$$;

-- -----------------------------------------------------------------------------
-- Göreve atanma → atanan kişi
-- -----------------------------------------------------------------------------
create or replace function public.task_assignees_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_title text;
begin
  select t.title into v_title from public.tasks t where t.id = new.task_id;
  perform public.notify_user(
    new.user_id, new.task_id, 'assigned',
    format('Sana yeni görev atandı: “%s”', v_title));
  return null;
end;
$$;

create trigger task_assignees_95_notify
  after insert on public.task_assignees
  for each row execute function public.task_assignees_notify();

-- -----------------------------------------------------------------------------
-- Durum değişiklikleri
--   Bekliyor'dan çıktı          → görevin atananları
--   Tamamlandı                  → ekibin liderleri
--   Tamamlandı (bağlı görevler) → bu göreve bağlı, hâlâ Bekliyor'daki görevlerin atananları
-- -----------------------------------------------------------------------------
create or replace function public.tasks_notify_status()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_actor_name text := coalesce(public.profile_display_name((select auth.uid())), 'Bir kullanıcı');
begin
  if old.status = 'waiting' and new.status <> 'waiting' then
    for r in
      select ta.user_id from public.task_assignees ta where ta.task_id = new.id
    loop
      perform public.notify_user(
        r.user_id, new.id, 'unblocked',
        format('“%s” artık beklemiyor', new.title));
    end loop;
  end if;

  if new.status = 'done' and old.status <> 'done' then
    for r in
      select tm.user_id from public.team_members tm
      where tm.team_id = new.team_id and tm.role = 'leader'
    loop
      perform public.notify_user(
        r.user_id, new.id, 'completed',
        format('%s, “%s” görevini tamamladı', v_actor_name, new.title));
    end loop;

    for r in
      select distinct w.id as task_id, w.title, ta.user_id
      from public.tasks w
      join public.task_assignees ta on ta.task_id = w.id
      where w.blocked_by_task_id = new.id and w.status = 'waiting'
    loop
      perform public.notify_user(
        r.user_id, r.task_id, 'unblocked',
        format('“%s” tamamlandı — “%s” başlayabilir', new.title, r.title));
    end loop;
  end if;

  return null;
end;
$$;

create trigger tasks_95_notify_status
  after update of status on public.tasks
  for each row
  when (old.status is distinct from new.status)
  execute function public.tasks_notify_status();

-- -----------------------------------------------------------------------------
-- Teslime 24 saat kala → atananlar (pg_cron, günde bir kez)
-- Teslim tarihi İstanbul'a göre "yarın" olan, bitmemiş görevler.
-- -----------------------------------------------------------------------------
create or replace function public.notify_due_soon()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.notifications (user_id, task_id, type, message)
  select ta.user_id, t.id, 'due_soon', format('“%s” yarın teslim', t.title)
  from public.tasks t
  join public.task_assignees ta on ta.task_id = t.id
  join public.profiles p on p.id = ta.user_id and p.status = 'active'
  where t.status <> 'done'
    and t.due_date = (now() at time zone 'Europe/Istanbul')::date + 1
  on conflict (task_id, user_id) where type = 'due_soon' do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Bu fonksiyonlar yalnızca trigger'lardan / cron'dan çağrılır; API'den çağrılamaz.
revoke execute on function public.notify_user(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.notify_due_soon() from public, anon, authenticated;
revoke execute on function public.task_assignees_notify() from public, anon, authenticated;
revoke execute on function public.tasks_notify_status() from public, anon, authenticated;
revoke execute on function public.profile_display_name(uuid) from public, anon, authenticated;

-- pg_cron saatleri UTC'dir; İstanbul yıl boyu UTC+3 → 06:00 UTC = 09:00 İstanbul.
-- Aynı adla tekrar çağrılırsa mevcut işi günceller.
select cron.schedule('notify-due-soon', '0 6 * * *', 'select public.notify_due_soon()');
