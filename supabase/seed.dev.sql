-- =============================================================================
-- Vefa Görev Takip — Geliştirme seed'i (YALNIZCA LOKAL)
-- Sahte kullanıcılar, ekip üyelikleri ve her durumda örnek görevler.
-- Tüm sahte kullanıcıların şifresi: vefa1234
-- seed.sql'den sonra çalışır (ekipler ve etiketler orada).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Kullanıcılar (auth.users + auth.identities) → profiles trigger ile oluşur
-- -----------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000',
  v.id::uuid, 'authenticated', 'authenticated', v.email,
  extensions.crypt('vefa1234', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', v.full_name),
  now(), now(), '', '', '', ''
from (values
  ('00000000-0000-4000-a000-000000000001', 'kaptan@vefa.dev',   'Deniz Kaptan'),
  ('00000000-0000-4000-a000-000000000002', 'ali.efe@vefa.dev',  'Ali Efe'),
  ('00000000-0000-4000-a000-000000000003', 'zeynep@vefa.dev',   'Zeynep Kaya'),
  ('00000000-0000-4000-a000-000000000004', 'ayse@vefa.dev',     'Ayşe Demir'),
  ('00000000-0000-4000-a000-000000000005', 'can@vefa.dev',      'Can Yıldız'),
  ('00000000-0000-4000-a000-000000000006', 'mehmet@vefa.dev',   'Mehmet Arslan'),
  ('00000000-0000-4000-a000-000000000007', 'elif@vefa.dev',     'Elif Şahin'),
  ('00000000-0000-4000-a000-000000000008', 'bekleyen@vefa.dev', 'Burak Bekler')
) as v (id, email, full_name);

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select gen_random_uuid(), u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.email like '%@vefa.dev';

-- Onaylı kullanıcılar; bekleyen@vefa.dev 'pending' kalır
update public.profiles set status = 'active'
where email like '%@vefa.dev' and email <> 'bekleyen@vefa.dev';

update public.profiles set is_admin = true where email = 'kaptan@vefa.dev';

-- -----------------------------------------------------------------------------
-- Ekip üyelikleri
-- Ayşe: Elektronik lideri + Yazılım üyesi; Elif: Mekanik + Elektronik üyesi
-- -----------------------------------------------------------------------------
insert into public.team_members (team_id, user_id, role)
select t.id, v.user_id::uuid, v.role
from (values
  ('yazilim',    '00000000-0000-4000-a000-000000000002', 'leader'),
  ('yazilim',    '00000000-0000-4000-a000-000000000003', 'member'),
  ('yazilim',    '00000000-0000-4000-a000-000000000004', 'member'),
  ('elektronik', '00000000-0000-4000-a000-000000000004', 'leader'),
  ('elektronik', '00000000-0000-4000-a000-000000000005', 'member'),
  ('elektronik', '00000000-0000-4000-a000-000000000007', 'member'),
  ('mekanik',    '00000000-0000-4000-a000-000000000006', 'leader'),
  ('mekanik',    '00000000-0000-4000-a000-000000000007', 'member')
) as v (team_slug, user_id, role)
join public.teams t on t.slug = v.team_slug;

-- -----------------------------------------------------------------------------
-- Görevler — hafta ofseti: 0 = bu hafta, -7 = geçen hafta, 7 = gelecek hafta
-- -----------------------------------------------------------------------------
insert into public.tasks (
  id, team_id, title, description, status, waiting_note, blocked_by_task_id,
  due_date, week_start, position, output_note, output_links, created_by
)
select
  v.id::uuid, t.id, v.title, v.description, v.status, v.waiting_note,
  v.blocked_by::uuid, w.monday + v.due_offset, w.monday + v.week_offset,
  v.pos, v.output_note, v.output_links::text[], v.created_by::uuid
from (values
  -- Yazılım ---------------------------------------------------------------
  ('10000000-0000-4000-a000-000000000001', 'yazilim', 'Hover kontrolcü testi',
   'Hover modunda irtifa tutma kontrolcüsünün SITL ortamında testi.',
   'in_progress', null::text, null::text, 3, 0, 1000::float8, null::text, '{}',
   '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000002', 'yazilim', 'CFD sonuçlarını simülasyona aktar',
   'Aerodinamik katsayıları simülasyon modeline işle.',
   'waiting', 'CFD verisi gelince başlayacak', null, 4, 0, 2000, null, '{}',
   '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000003', 'yazilim', 'Telemetri loglama altyapısı',
   null, 'not_started', null, null, 5, 0, 3000, null, '{}',
   '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000004', 'yazilim', 'Uçuş öncesi diagnostik ekranı',
   'Sensör ve batarya durumlarını gösteren kontrol ekranı.',
   'done', null, null, 1, 0, 4000,
   'Ekran yer istasyonuna eklendi, demo videosu Drive''da.',
   '{https://github.com/vefa-havacilik/transwing-gcs/pull/42,https://drive.google.com/drive/folders/ornek}',
   '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000005', 'yazilim', 'Simülasyon ortamı kurulumu',
   'Gazebo + PX4 SITL kurulum dokümanı.', 'not_started', null, null, null, 0, 5000, null, '{}',
   '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000006', 'yazilim', 'PID katsayılarının ayarlanması',
   null, 'in_progress', null, null, -2, -7, 6000, null, '{}',
   '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000016', 'yazilim', 'Otonom iniş senaryoları',
   null, 'not_started', null, null, 11, 7, 7000, null, '{}',
   '00000000-0000-4000-a000-000000000002'),
  -- Elektronik ------------------------------------------------------------
  ('10000000-0000-4000-a000-000000000007', 'elektronik', 'Sensör kablolaması',
   null, 'done', null, null, 2, 0, 1000,
   'Tüm sensörlerin kablolaması tamamlandı, şema güncellendi.', '{}',
   '00000000-0000-4000-a000-000000000004'),
  ('10000000-0000-4000-a000-000000000008', 'elektronik', 'IMU sensör entegrasyonu',
   null, 'in_progress', null, null, 1, 0, 2000, null, '{}',
   '00000000-0000-4000-a000-000000000004'),
  ('10000000-0000-4000-a000-000000000009', 'elektronik', 'Güç dağıtım kartı testi',
   null, 'waiting', 'Kanat menteşe montajı bitince gövdede test edilecek',
   '10000000-0000-4000-a000-000000000011', 6, 0, 3000, null, '{}',
   '00000000-0000-4000-a000-000000000004'),
  ('10000000-0000-4000-a000-000000000010', 'elektronik', 'Kablo demeti etiketleme',
   null, 'not_started', null, null, null, 0, 4000, null, '{}',
   '00000000-0000-4000-a000-000000000004'),
  -- Mekanik ---------------------------------------------------------------
  ('10000000-0000-4000-a000-000000000011', 'mekanik', 'Kanat menteşe montajı',
   null, 'in_progress', null, null, 1, 0, 1000, null, '{}',
   '00000000-0000-4000-a000-000000000006'),
  ('10000000-0000-4000-a000-000000000012', 'mekanik', 'CAD modeli revizyonu',
   'Katlanır kanat bağlantı noktalarının revizyonu.', 'in_progress', null, null, 2, 0, 2000,
   null, '{}', '00000000-0000-4000-a000-000000000006'),
  ('10000000-0000-4000-a000-000000000013', 'mekanik', 'Montaj planı',
   null, 'waiting', 'CAD verisi gelince başlayacak',
   '10000000-0000-4000-a000-000000000012', 6, 0, 3000, null, '{}',
   '00000000-0000-4000-a000-000000000006'),
  ('10000000-0000-4000-a000-000000000014', 'mekanik', 'Kanat katlanma mekanizması prototipi',
   null, 'done', null, null, -3, -7, 4000, null,
   '{https://drive.google.com/drive/folders/prototip-fotograflari}',
   '00000000-0000-4000-a000-000000000006'),
  ('10000000-0000-4000-a000-000000000015', 'mekanik', 'Gövde bağlantı parçaları',
   null, 'waiting', 'Tedarikçiden alüminyum profil bekleniyor', null, -3, -7, 5000, null, '{}',
   '00000000-0000-4000-a000-000000000006')
) as v (id, team_slug, title, description, status, waiting_note, blocked_by,
        due_offset, week_offset, pos, output_note, output_links, created_by)
join public.teams t on t.slug = v.team_slug
cross join (
  select date_trunc('week', now() at time zone 'Europe/Istanbul')::date as monday
) w;

-- -----------------------------------------------------------------------------
-- Atamalar (05, 10 atanmamış bırakıldı → özet panelinde görünsün)
-- -----------------------------------------------------------------------------
insert into public.task_assignees (task_id, user_id)
select v.task_id::uuid, v.user_id::uuid
from (values
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000003'),
  ('10000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000003'),
  ('10000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004'),
  ('10000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000003'),
  ('10000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000016', '00000000-0000-4000-a000-000000000003'),
  ('10000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000005'),
  ('10000000-0000-4000-a000-000000000008', '00000000-0000-4000-a000-000000000004'),
  ('10000000-0000-4000-a000-000000000008', '00000000-0000-4000-a000-000000000007'),
  ('10000000-0000-4000-a000-000000000009', '00000000-0000-4000-a000-000000000005'),
  ('10000000-0000-4000-a000-000000000011', '00000000-0000-4000-a000-000000000006'),
  ('10000000-0000-4000-a000-000000000011', '00000000-0000-4000-a000-000000000007'),
  ('10000000-0000-4000-a000-000000000012', '00000000-0000-4000-a000-000000000006'),
  ('10000000-0000-4000-a000-000000000013', '00000000-0000-4000-a000-000000000007'),
  ('10000000-0000-4000-a000-000000000014', '00000000-0000-4000-a000-000000000006'),
  ('10000000-0000-4000-a000-000000000015', '00000000-0000-4000-a000-000000000007')
) as v (task_id, user_id);

-- -----------------------------------------------------------------------------
-- Etiketler
-- -----------------------------------------------------------------------------
insert into public.task_tags (task_id, tag_id)
select v.task_id::uuid, tg.id
from (values
  ('10000000-0000-4000-a000-000000000001', 'yazilim',    'hover'),
  ('10000000-0000-4000-a000-000000000002', 'yazilim',    'simülasyon'),
  ('10000000-0000-4000-a000-000000000003', 'yazilim',    'altyapı'),
  ('10000000-0000-4000-a000-000000000004', 'yazilim',    'diagnostik'),
  ('10000000-0000-4000-a000-000000000005', 'yazilim',    'simülasyon'),
  ('10000000-0000-4000-a000-000000000006', 'yazilim',    'hover'),
  ('10000000-0000-4000-a000-000000000007', 'elektronik', 'kablolama'),
  ('10000000-0000-4000-a000-000000000008', 'elektronik', 'sensör entegrasyonu'),
  ('10000000-0000-4000-a000-000000000010', 'elektronik', 'kablolama'),
  ('10000000-0000-4000-a000-000000000011', 'mekanik',    'montaj'),
  ('10000000-0000-4000-a000-000000000012', 'mekanik',    'kanat mekanizması'),
  ('10000000-0000-4000-a000-000000000013', 'mekanik',    'montaj'),
  ('10000000-0000-4000-a000-000000000014', 'mekanik',    'kanat mekanizması'),
  ('10000000-0000-4000-a000-000000000015', 'mekanik',    'montaj')
) as v (task_id, team_slug, tag_name)
join public.teams t on t.slug = v.team_slug
join public.tags tg on tg.team_id = t.id and tg.name = v.tag_name;

-- -----------------------------------------------------------------------------
-- Geçmişi geriye tarihle (özet paneli: "7 günden uzun süredir bekliyor")
-- -----------------------------------------------------------------------------
update public.tasks set created_at = now() - interval '10 days'
where id = '10000000-0000-4000-a000-000000000015';
update public.task_events set created_at = now() - interval '10 days'
where task_id = '10000000-0000-4000-a000-000000000015';

update public.tasks set created_at = now() - interval '3 days'
where id = '10000000-0000-4000-a000-000000000002';
update public.task_events set created_at = now() - interval '3 days'
where task_id = '10000000-0000-4000-a000-000000000002';
