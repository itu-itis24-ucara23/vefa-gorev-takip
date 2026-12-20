-- =============================================================================
-- RLS ve veritabanı kuralları testleri (pgTAP)
-- Çalıştırma: npx supabase test db
-- Her şey bir transaction içinde; sonunda geri alınır.
--
-- Kişiler:
--   A  admin (kaptan)                 f0…0a
--   L  Yazılım lideri                 f0…0b
--   M  Yazılım üyesi (T1'e atanmış)   f0…0c
--   M2 Yazılım üyesi (T2'ye atanmış)  f0…0d
--   K  Mekanik üyesi (T3'e atanmış)   f0…0e
--   P  onay bekleyen                  f0…0f
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- -----------------------------------------------------------------------------
-- Fixture'lar (postgres olarak)
-- -----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('f0000000-0000-4000-a000-00000000000a', 'test-admin@test.dev'),
  ('f0000000-0000-4000-a000-00000000000b', 'test-leader@test.dev'),
  ('f0000000-0000-4000-a000-00000000000c', 'test-member@test.dev'),
  ('f0000000-0000-4000-a000-00000000000d', 'test-member2@test.dev'),
  ('f0000000-0000-4000-a000-00000000000e', 'test-mekanik@test.dev'),
  ('f0000000-0000-4000-a000-00000000000f', 'test-pending@test.dev');

select is(
  (select status from public.profiles where id = 'f0000000-0000-4000-a000-00000000000f'),
  'pending',
  'Yeni kullanıcı trigger ile pending olarak oluşur'
);

update public.profiles set status = 'active'
where id in ('f0000000-0000-4000-a000-00000000000a', 'f0000000-0000-4000-a000-00000000000b',
             'f0000000-0000-4000-a000-00000000000c', 'f0000000-0000-4000-a000-00000000000d',
             'f0000000-0000-4000-a000-00000000000e');
update public.profiles set is_admin = true where id = 'f0000000-0000-4000-a000-00000000000a';

insert into public.team_members (team_id, user_id, role)
select t.id, v.user_id::uuid, v.role
from (values
  ('yazilim', 'f0000000-0000-4000-a000-00000000000b', 'leader'),
  ('yazilim', 'f0000000-0000-4000-a000-00000000000c', 'member'),
  ('yazilim', 'f0000000-0000-4000-a000-00000000000d', 'member'),
  ('mekanik', 'f0000000-0000-4000-a000-00000000000e', 'member')
) v (slug, user_id, role)
join public.teams t on t.slug = v.slug;

insert into public.tasks (id, team_id, title, week_start)
select v.id::uuid, t.id, v.title, date_trunc('week', now())::date
from (values
  ('f1000000-0000-4000-a000-000000000001', 'yazilim', 'Test T1'),
  ('f1000000-0000-4000-a000-000000000002', 'yazilim', 'Test T2'),
  ('f1000000-0000-4000-a000-000000000003', 'mekanik', 'Test T3')
) v (id, slug, title)
join public.teams t on t.slug = v.slug;

insert into public.task_assignees (task_id, user_id) values
  ('f1000000-0000-4000-a000-000000000001', 'f0000000-0000-4000-a000-00000000000c'),
  ('f1000000-0000-4000-a000-000000000002', 'f0000000-0000-4000-a000-00000000000d'),
  ('f1000000-0000-4000-a000-000000000003', 'f0000000-0000-4000-a000-00000000000e');

-- =============================================================================
-- Onay bekleyen kullanıcı (P)
-- =============================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-00000000000f","role":"authenticated"}';

select is((select count(*)::int from public.tasks), 0,
  'Onay bekleyen kullanıcı hiçbir görevi göremez');
select is((select count(*)::int from public.teams), 0,
  'Onay bekleyen kullanıcı hiçbir ekibi göremez');
select is((select count(*)::int from public.profiles), 1,
  'Onay bekleyen kullanıcı yalnızca kendi profilini görür');
select throws_ok(
  $$update public.profiles set status = 'active' where id = 'f0000000-0000-4000-a000-00000000000f'$$,
  '42501', null, 'Onay bekleyen kullanıcı kendini onaylayamaz');

-- =============================================================================
-- Yazılım üyesi (M)
-- =============================================================================
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-00000000000c","role":"authenticated"}';

select is(
  (select count(*)::int from public.tasks where id in (
    'f1000000-0000-4000-a000-000000000001', 'f1000000-0000-4000-a000-000000000002',
    'f1000000-0000-4000-a000-000000000003')),
  2, 'Üye kendi ekibinin görevlerini görür');
select is(
  (select count(*)::int from public.tasks t join public.teams tm on tm.id = t.team_id
   where tm.slug = 'mekanik'),
  0, 'Üye başka ekibin görevini göremez');
select is(
  (select count(*)::int from public.task_events e join public.teams tm on tm.id = e.team_id
   where tm.slug = 'mekanik'),
  0, 'Üye başka ekibin görev geçmişini göremez');
select is(
  (select count(*)::int from public.tags tg join public.teams tm on tm.id = tg.team_id
   where tm.slug = 'mekanik'),
  0, 'Üye başka ekibin etiketlerini göremez');

-- Kendine atanmamış kart: RLS satırı filtreler, değişiklik olmaz
update public.tasks set status = 'in_progress' where id = 'f1000000-0000-4000-a000-000000000002';
select is(
  (select status from public.tasks where id = 'f1000000-0000-4000-a000-000000000002'),
  'not_started', 'Üye kendine atanmamış kartın durumunu değiştiremez');

select lives_ok(
  $$update public.tasks set status = 'in_progress', position = 42
    where id = 'f1000000-0000-4000-a000-000000000001'$$,
  'Üye kendine atanmış kartın durumunu ve sırasını değiştirebilir');
select is(
  (select status from public.tasks where id = 'f1000000-0000-4000-a000-000000000001'),
  'in_progress', 'Durum güncellendi');
select ok(
  exists (select 1 from public.task_events
          where task_id = 'f1000000-0000-4000-a000-000000000001'
            and event_type = 'status_changed'
            and actor_id = 'f0000000-0000-4000-a000-00000000000c'),
  'Durum değişikliği yapan kişiyle birlikte geçmişe yazılır');

select throws_ok(
  $$update public.tasks set title = 'Yeni başlık' where id = 'f1000000-0000-4000-a000-000000000001'$$,
  '42501', null, 'Üye başlığı değiştiremez');
select throws_ok(
  $$update public.tasks set description = 'x' where id = 'f1000000-0000-4000-a000-000000000001'$$,
  '42501', null, 'Üye açıklamayı değiştiremez');
select throws_ok(
  $$update public.tasks set due_date = current_date where id = 'f1000000-0000-4000-a000-000000000001'$$,
  '42501', null, 'Üye teslim tarihini değiştiremez');
select throws_ok(
  $$insert into public.task_assignees (task_id, user_id)
    values ('f1000000-0000-4000-a000-000000000001', 'f0000000-0000-4000-a000-00000000000d')$$,
  '42501', null, 'Üye atananları değiştiremez');
select throws_ok(
  $$insert into public.tasks (team_id, title, week_start)
    values ((select id from public.teams where slug = 'yazilim'), 'x', date_trunc('week', now())::date)$$,
  '42501', null, 'Üye görev oluşturamaz');

-- Çıktı kuralı
select throws_ok(
  $$update public.tasks set status = 'done' where id = 'f1000000-0000-4000-a000-000000000001'$$,
  '23514', null, 'Çıktısız görev done olamaz');
select lives_ok(
  $$update public.tasks set status = 'done', output_links = '{https://example.com/rapor}'
    where id = 'f1000000-0000-4000-a000-000000000001'$$,
  'Çıktı linki ile görev done olabilir');
select isnt(
  (select completed_at from public.tasks where id = 'f1000000-0000-4000-a000-000000000001'),
  null, 'completed_at otomatik set edilir');
select lives_ok(
  $$update public.tasks set status = 'in_progress' where id = 'f1000000-0000-4000-a000-000000000001'$$,
  'Görev done''dan çıkabilir');
select is(
  (select completed_at from public.tasks where id = 'f1000000-0000-4000-a000-000000000001'),
  null, 'done''dan çıkınca completed_at null olur');

-- Bekleme kuralı
select throws_ok(
  $$update public.tasks set status = 'waiting' where id = 'f1000000-0000-4000-a000-000000000001'$$,
  '23514', null, 'Bekleme notu olmadan Bekliyor''a geçilemez');
select lives_ok(
  $$update public.tasks set status = 'waiting', waiting_note = 'CFD verisi gelince başlayacak'
    where id = 'f1000000-0000-4000-a000-000000000001'$$,
  'Üye kendi kartına bekleme notu yazabilir');

-- Doğrudan yazılamayan tablolar
select throws_ok(
  $$update public.profiles set is_admin = true where id = 'f0000000-0000-4000-a000-00000000000c'$$,
  '42501', null, 'Üye kendini admin yapamaz');
select throws_ok(
  $$insert into public.task_events (team_id, event_type)
    values ((select id from public.teams where slug = 'yazilim'), 'edited')$$,
  '42501', null, 'task_events elle yazılamaz');
select throws_ok(
  $$insert into public.team_members (team_id, user_id, role)
    values ((select id from public.teams where slug = 'yazilim'),
            'f0000000-0000-4000-a000-00000000000c', 'leader')$$,
  '42501', null, 'Üye kendini lider yapamaz');

-- =============================================================================
-- Mekanik üyesi (K)
-- =============================================================================
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-00000000000e","role":"authenticated"}';

select is(
  (select count(*)::int from public.tasks t join public.teams tm on tm.id = t.team_id
   where tm.slug = 'yazilim'),
  0, 'Mekanik üyesi Yazılım görevlerini göremez');

-- =============================================================================
-- Yazılım lideri (L)
-- =============================================================================
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-00000000000b","role":"authenticated"}';

select lives_ok(
  $$insert into public.tasks (team_id, title, week_start)
    values ((select id from public.teams where slug = 'yazilim'), 'Lider görevi', date_trunc('week', now())::date)$$,
  'Lider kendi ekibine görev açabilir');
select throws_ok(
  $$insert into public.tasks (team_id, title, week_start)
    values ((select id from public.teams where slug = 'mekanik'), 'Yetkisiz', date_trunc('week', now())::date)$$,
  '42501', null, 'Lider başka ekibe görev açamaz');
select lives_ok(
  $$update public.tasks set title = 'T2 yeni başlık' where id = 'f1000000-0000-4000-a000-000000000002'$$,
  'Lider ekibindeki görevin başlığını değiştirebilir');
select lives_ok(
  $$insert into public.task_tags (task_id, tag_id)
    values ('f1000000-0000-4000-a000-000000000002',
            (select id from public.tags where name = 'hover'))$$,
  'Lider kendi ekibinin etiketini ekleyebilir');
select lives_ok(
  $$insert into public.task_assignees (task_id, user_id)
    values ('f1000000-0000-4000-a000-000000000002', 'f0000000-0000-4000-a000-00000000000c')$$,
  'Lider ekip üyesini atayabilir (birden fazla atanan)');
select throws_ok(
  $$insert into public.tags (team_id, name)
    values ((select id from public.teams where slug = 'mekanik'), 'yetkisiz')$$,
  '42501', null, 'Lider başka ekibin etiketini oluşturamaz');

-- =============================================================================
-- Admin (A)
-- =============================================================================
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-00000000000a","role":"authenticated"}';

select ok(
  (select count(*) from public.tasks) >= 3,
  'Admin tüm ekiplerin görevlerini görür');
select throws_ok(
  $$insert into public.task_tags (task_id, tag_id)
    values ('f1000000-0000-4000-a000-000000000002',
            (select id from public.tags where name = 'montaj'))$$,
  '23514', null, 'Başka ekibin etiketi göreve eklenemez (admin bile)');
select throws_ok(
  $$insert into public.task_assignees (task_id, user_id)
    values ('f1000000-0000-4000-a000-000000000002', 'f0000000-0000-4000-a000-00000000000e')$$,
  '23514', null, 'Ekip üyesi olmayan kişi göreve atanamaz');
select throws_ok(
  $$insert into public.tasks (team_id, title, week_start)
    values ((select id from public.teams where slug = 'yazilim'), 'Salı', date_trunc('week', now())::date + 1)$$,
  '23514', null, 'week_start Pazartesi olmak zorunda');
select lives_ok(
  $$delete from public.tasks where id = 'f1000000-0000-4000-a000-000000000003'$$,
  'Admin görev silebilir');
select ok(
  exists (select 1 from public.task_events
          where event_type = 'deleted' and from_value ->> 'task_id' = 'f1000000-0000-4000-a000-000000000003'),
  'Silme olayı geçmişe yazılır');

select * from finish();
rollback;
