-- =============================================================================
-- Bildirim trigger'ları, teslim yaklaşıyor işi ve notifications RLS testleri (pgTAP)
-- Çalıştırma: npx supabase test db
--
-- Kişiler:
--   L  Yazılım lideri   f2…0b
--   M  Yazılım üyesi    f2…0c
--   M2 Yazılım üyesi    f2…0d
-- Görevler:
--   T1 (M'ye atanmış), T2 (M2'ye atanmış, T1'e bağlı ve Bekliyor), T3 (boş), T4 (M, yarın teslim)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('f2000000-0000-4000-a000-00000000000b', 'n-leader@test.dev'),
  ('f2000000-0000-4000-a000-00000000000c', 'n-member@test.dev'),
  ('f2000000-0000-4000-a000-00000000000d', 'n-member2@test.dev');
update public.profiles set status = 'active', full_name = 'Test Üye'
where id = 'f2000000-0000-4000-a000-00000000000c';
update public.profiles set status = 'active'
where id in ('f2000000-0000-4000-a000-00000000000b', 'f2000000-0000-4000-a000-00000000000d');

insert into public.team_members (team_id, user_id, role)
select t.id, v.user_id::uuid, v.role
from (values
  ('f2000000-0000-4000-a000-00000000000b', 'leader'),
  ('f2000000-0000-4000-a000-00000000000c', 'member'),
  ('f2000000-0000-4000-a000-00000000000d', 'member')
) v (user_id, role)
cross join public.teams t where t.slug = 'yazilim';

insert into public.tasks (id, team_id, title, week_start, status, waiting_note, blocked_by_task_id, due_date)
select v.id::uuid, t.id, v.title, date_trunc('week', now())::date, v.status, v.note,
       v.blocked::uuid, v.due::date
from (values
  ('f3000000-0000-4000-a000-000000000001', 'N T1', 'in_progress', null, null, null),
  ('f3000000-0000-4000-a000-000000000002', 'N T2', 'waiting', 'T1 bitince', 'f3000000-0000-4000-a000-000000000001', null),
  ('f3000000-0000-4000-a000-000000000003', 'N T3', 'not_started', null, null, null),
  ('f3000000-0000-4000-a000-000000000004', 'N T4', 'not_started', null, null,
     ((now() at time zone 'Europe/Istanbul')::date + 1)::text)
) v (id, title, status, note, blocked, due)
cross join public.teams t where t.slug = 'yazilim';

insert into public.task_assignees (task_id, user_id) values
  ('f3000000-0000-4000-a000-000000000001', 'f2000000-0000-4000-a000-00000000000c'),
  ('f3000000-0000-4000-a000-000000000002', 'f2000000-0000-4000-a000-00000000000d'),
  ('f3000000-0000-4000-a000-000000000004', 'f2000000-0000-4000-a000-00000000000c');

-- Fixture bildirimlerini temizle; testler yalnızca aşağıdaki eylemlere bakar.
delete from public.notifications
where user_id in ('f2000000-0000-4000-a000-00000000000b', 'f2000000-0000-4000-a000-00000000000c',
                  'f2000000-0000-4000-a000-00000000000d');

create temp view n as
  select user_id, task_id, type, message from public.notifications;
grant select on n to authenticated;

-- =============================================================================
-- Atanma (lider atar)
-- =============================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"f2000000-0000-4000-a000-00000000000b","role":"authenticated"}';

insert into public.task_assignees (task_id, user_id) values
  ('f3000000-0000-4000-a000-000000000003', 'f2000000-0000-4000-a000-00000000000c'),
  ('f3000000-0000-4000-a000-000000000003', 'f2000000-0000-4000-a000-00000000000b');

reset role;
select is(
  (select message from n where user_id = 'f2000000-0000-4000-a000-00000000000c'
     and task_id = 'f3000000-0000-4000-a000-000000000003' and type = 'assigned'),
  'Sana yeni görev atandı: “N T3”', 'Atanan kişiye bildirim gider');
select is(
  (select count(*)::int from n where user_id = 'f2000000-0000-4000-a000-00000000000b'),
  0, 'Kendini atayan kişiye bildirim gitmez');

-- =============================================================================
-- Tamamlanma (üye T1'i bitirir)
-- =============================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"f2000000-0000-4000-a000-00000000000c","role":"authenticated"}';
update public.tasks set status = 'done', output_note = 'Bitti'
where id = 'f3000000-0000-4000-a000-000000000001';

reset role;
select is(
  (select message from n where user_id = 'f2000000-0000-4000-a000-00000000000b'
     and task_id = 'f3000000-0000-4000-a000-000000000001' and type = 'completed'),
  'Test Üye, “N T1” görevini tamamladı', 'Görev tamamlanınca ekip liderine bildirim gider');
select is(
  (select message from n where user_id = 'f2000000-0000-4000-a000-00000000000d'
     and task_id = 'f3000000-0000-4000-a000-000000000002' and type = 'unblocked'),
  '“N T1” tamamlandı — “N T2” başlayabilir',
  'Bağlı olunan görev tamamlanınca bekleyen görevin atananına bildirim gider');
select is(
  (select count(*)::int from n where user_id = 'f2000000-0000-4000-a000-00000000000c'
     and type <> 'assigned'),
  0, 'Görevi tamamlayan kişiye kendi eylemi için bildirim gitmez');

-- =============================================================================
-- Bekliyor'dan çıkma (lider T2'yi Devam Ediyor'a alır)
-- =============================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"f2000000-0000-4000-a000-00000000000b","role":"authenticated"}';
update public.tasks set status = 'in_progress' where id = 'f3000000-0000-4000-a000-000000000002';

reset role;
select is(
  (select message from n where user_id = 'f2000000-0000-4000-a000-00000000000d'
     and task_id = 'f3000000-0000-4000-a000-000000000002' and message like '%beklemiyor'),
  '“N T2” artık beklemiyor', 'Görev Bekliyor''dan çıkınca atananlara bildirim gider');

-- =============================================================================
-- Teslim yaklaşıyor (cron fonksiyonu)
-- =============================================================================
select ok(public.notify_due_soon() >= 1, 'notify_due_soon yarın teslim olan görevler için bildirim üretir');
select is(
  (select message from n where user_id = 'f2000000-0000-4000-a000-00000000000c'
     and task_id = 'f3000000-0000-4000-a000-000000000004' and type = 'due_soon'),
  '“N T4” yarın teslim', 'Teslim yaklaşıyor mesajı');
select is(public.notify_due_soon(), 0, 'İkinci çalıştırmada aynı görev için tekrar bildirim üretilmez');
select is(
  (select count(*)::int from n where task_id = 'f3000000-0000-4000-a000-000000000001'
     and type = 'due_soon'),
  0, 'Teslim tarihi yarın olmayan görev için bildirim yok');
select is(
  (select jobname || ' ' || schedule from cron.job where jobname = 'notify-due-soon'),
  'notify-due-soon 0 6 * * *', 'pg_cron işi 06:00 UTC (09:00 İstanbul) için planlı');

-- =============================================================================
-- notifications RLS (M)
-- =============================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"f2000000-0000-4000-a000-00000000000c","role":"authenticated"}';

select is(
  (select count(*)::int from public.notifications where user_id <> 'f2000000-0000-4000-a000-00000000000c'),
  0, 'Kullanıcı başkasının bildirimini göremez');
select ok(
  (select count(*) from public.notifications) >= 2, 'Kullanıcı kendi bildirimlerini görür');
select lives_ok(
  $$update public.notifications set read_at = now() where read_at is null$$,
  'Kullanıcı kendi bildirimlerini okundu işaretleyebilir');
select is(
  (select count(*)::int from public.notifications where read_at is null), 0, 'Hepsi okundu');
select throws_ok(
  $$update public.notifications set message = 'x'$$,
  '42501', null, 'Bildirim mesajı değiştirilemez');
select throws_ok(
  $$insert into public.notifications (user_id, type, message)
    values ('f2000000-0000-4000-a000-00000000000d', 'assigned', 'sahte')$$,
  '42501', null, 'Bildirim elle eklenemez');
select throws_ok(
  $$select public.notify_user('f2000000-0000-4000-a000-00000000000d', null, 'assigned', 'sahte')$$,
  '42501', null, 'notify_user API''den çağrılamaz');
select throws_ok(
  $$select public.notify_due_soon()$$,
  '42501', null, 'notify_due_soon API''den çağrılamaz');

reset role;
select is(
  (select count(*)::int from public.notifications
   where user_id = 'f2000000-0000-4000-a000-00000000000d' and read_at is not null),
  0, 'Başkasının bildirimi okundu işaretlenmedi');

select * from finish();
rollback;
