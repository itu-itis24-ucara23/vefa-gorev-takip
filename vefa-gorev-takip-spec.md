# Vefa Görev Takip Platformu — Proje Spesifikasyonu

> Bu dosya Claude Code için hazırlanmıştır. Uygulamayı bu spesifikasyona göre, aşağıdaki **Geliştirme Aşamaları** sırasıyla kur. Belirsiz kalan bir noktada en basit çözümü seç ve `DECISIONS.md` dosyasına kısa bir not düş.

## 1. Amaç ve kapsam

İTÜ Vefa Havacılık **Transwing** projesi için hafif bir görev atama ve takip platformu. Üç ekip var: **Yazılım**, **Elektronik**, **Mekanik**. Her hafta yeni görevler dağıtılıyor. Bazı görevler dış veriye ya da başka bir işe bağımlı (örn. "CFD verisi gelince başlayacak"). Her görevin görünür bir **çıktısı** olmalı.

**Bu bir Jira/ClickUp klonu değildir.** Küçük ekipler için sade, hızlı, Türkçe arayüzlü bir araç.

### Kapsam dışı (ilk sürümde YAPMA)
- Dosya yükleme (çıktılar yalnızca not + link)
- E-posta / push bildirimi (yalnızca uygulama içi bildirim)
- Kart yorumları
- Alt görevler, zaman takibi, Gantt, story point
- Birden fazla proje (tek proje: Transwing; ama şema ileride proje eklemeye engel olmasın)

## 2. Teknoloji

| Katman | Seçim |
|---|---|
| Framework | **Next.js (App Router) + TypeScript** |
| UI | **Tailwind CSS + shadcn/ui** |
| Sürükle-bırak | **@dnd-kit/core** (+ `@dnd-kit/sortable`) |
| Backend / DB | **Supabase** (Postgres, Auth, Realtime, Row Level Security) |
| Giriş | **Supabase Auth — Google OAuth** |
| Zamanlanmış iş | Supabase **pg_cron** (teslim tarihi yaklaşan bildirimi için) |
| Yayın | **Vercel** |
| Tarih | `date-fns` + `date-fns-tz`, saat dilimi **Europe/Istanbul**, hafta **Pazartesi** başlar (ISO hafta) |

- Arayüz dili **Türkçe**. Metinleri tek bir `lib/i18n/tr.ts` dosyasında topla (ileride İngilizce eklenebilsin).
- Tüm yetki kontrolleri **veritabanında RLS ile** yapılmalı; arayüzdeki gizleme sadece kolaylık içindir.
- Supabase migration'ları `supabase/migrations/` altında SQL olarak tutulmalı. Seed verisi `supabase/seed.sql`.
- Mobil uyumlu (responsive) olmalı — bkz. Bölüm 9.

## 3. Roller ve yetkiler

### Roller
- **Admin (kaptan):** Global rol. Her şeyi görür ve yapar. Kullanıcıları onaylar, ekiplere atar, ekip liderlerini belirler.
- **Ekip lideri:** Ekip bazlı rol. Bir kişi bir ekipte lider, başka bir ekipte üye olabilir.
- **Üye:** Ekip bazlı rol. Bir kullanıcı birden fazla ekibe üye olabilir.
- **Onay bekleyen:** Google ile ilk kez giriş yapmış ama admin tarafından henüz onaylanmamış kullanıcı. Hiçbir veri göremez; "Hesabın kaptan onayını bekliyor" ekranını görür.

### Giriş akışı
1. Kullanıcı "Google ile giriş yap" der.
2. İlk girişte `profiles` tablosuna `status = 'pending'` ile kayıt düşer (Postgres trigger ile `auth.users` insert'ünde).
3. Admin, **Üyeler** sayfasında kişiyi onaylar, bir veya birden fazla ekibe atar, gerekirse lider yapar.
4. İlk admin: `.env` içindeki `INITIAL_ADMIN_EMAIL` ile eşleşen e-posta ilk girişte otomatik `is_admin = true, status = 'active'` olur.
5. Admin bir kullanıcıyı **devre dışı** bırakabilir (`status = 'disabled'`); silme yok, geçmiş korunur.

### Yetki matrisi

| İşlem | Admin | Ekip lideri (kendi ekibi) | Üye |
|---|---|---|---|
| Tüm ekiplerin görevlerini görme | ✅ | ❌ (yalnızca üyesi olduğu ekipler) | ❌ (yalnızca üyesi olduğu ekipler) |
| Görev oluşturma | ✅ | ✅ | ❌ |
| Görev başlık/açıklama/atanan/teslim/etiket/hafta düzenleme | ✅ | ✅ | ❌ |
| Görev silme | ✅ | ✅ | ❌ |
| Kartı sürükleyip durum değiştirme | ✅ tüm kartlar | ✅ ekibindeki tüm kartlar | ✅ **yalnızca kendisine atanmış kartlar** |
| "Neyi bekliyor" notunu yazma | ✅ | ✅ | ✅ (kendi kartında) |
| Çıktı (sonuç notu + link) ekleme | ✅ | ✅ | ✅ (kendi kartında) |
| Ekip etiketlerini yönetme | ✅ | ✅ | ❌ |
| Görevleri sonraki haftaya taşıma | ✅ | ✅ | ❌ |
| Kullanıcı onaylama, ekibe atama, lider belirleme | ✅ | ❌ | ❌ |
| Admin özet paneli | ✅ | ✅ (yalnızca kendi ekibi) | ❌ |

## 4. Veri modeli

Aşağıdaki şema yol göstericidir; isimleri koru, gerekirse index/constraint ekle.

```sql
-- Kullanıcı profili (auth.users ile 1-1)
profiles (
  id uuid PK references auth.users,
  email text unique not null,
  full_name text,
  avatar_url text,
  is_admin boolean default false,
  status text check (status in ('pending','active','disabled')) default 'pending',
  created_at timestamptz default now()
)

teams (
  id uuid PK,
  name text unique not null,      -- 'Yazılım' | 'Elektronik' | 'Mekanik'
  slug text unique not null,      -- 'yazilim' | 'elektronik' | 'mekanik'
  color text not null,            -- board'da ekip rozeti rengi
  created_at timestamptz default now()
)

team_members (
  team_id uuid references teams on delete cascade,
  user_id uuid references profiles on delete cascade,
  role text check (role in ('leader','member')) default 'member',
  PRIMARY KEY (team_id, user_id)
)

tags (
  id uuid PK,
  team_id uuid references teams on delete cascade not null,
  name text not null,
  color text,
  unique (team_id, name)
)

tasks (
  id uuid PK,
  team_id uuid references teams not null,
  title text not null,
  description text,                         -- markdown destekli düz metin
  status text check (status in ('not_started','in_progress','waiting','done')) default 'not_started',
  waiting_note text,                        -- "neyi bekliyor"; status='waiting' iken zorunlu
  blocked_by_task_id uuid references tasks, -- opsiyonel: başka bir göreve bağımlılık
  due_date date,
  week_start date not null,                 -- sprint haftası, her zaman Pazartesi
  position double precision not null,       -- sütun içi sıralama (fractional indexing)
  output_note text,                         -- çıktı / sonuç notu
  output_links text[] default '{}',         -- çıktı linkleri (Drive, GitHub vb.)
  completed_at timestamptz,
  created_by uuid references profiles,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
)

task_assignees (
  task_id uuid references tasks on delete cascade,
  user_id uuid references profiles on delete cascade,
  PRIMARY KEY (task_id, user_id)
)

task_tags (
  task_id uuid references tasks on delete cascade,
  tag_id uuid references tags on delete cascade,
  PRIMARY KEY (task_id, tag_id)
)

-- Değişiklik geçmişi (trigger ile otomatik doldurulur)
task_events (
  id bigserial PK,
  task_id uuid references tasks on delete cascade,
  actor_id uuid references profiles,
  event_type text,     -- 'created','status_changed','assigned','unassigned','edited','output_added','moved_week','deleted'
  from_value jsonb,
  to_value jsonb,
  created_at timestamptz default now()
)

-- Uygulama içi bildirimler
notifications (
  id bigserial PK,
  user_id uuid references profiles on delete cascade,
  task_id uuid references tasks on delete cascade,
  type text,           -- 'assigned','due_soon','unblocked','completed'
  message text,
  read_at timestamptz,
  created_at timestamptz default now()
)
```

### Veritabanı kuralları (constraint / trigger)
- `week_start` her zaman Pazartesi olmalı (`check (extract(isodow from week_start) = 1)`).
- `status = 'waiting'` ise `waiting_note` boş olamaz.
- `status = 'done'` ise `output_note` veya `output_links` en az biri dolu olmalı (**her görevin bir çıktısı olmalı**). `completed_at` otomatik set edilir; `done`'dan çıkınca null'a döner.
- Bir göreve atanan kişi o görevin ekibinin üyesi olmalı (trigger ile kontrol).
- Bir göreve eklenen etiket o görevin ekibine ait olmalı (**ekipler birbirinin etiketini kullanamaz**).
- `tasks` üzerindeki her insert/update/delete ve `task_assignees` değişiklikleri `task_events`'e trigger ile yazılır (`actor_id = auth.uid()`).

### RLS özeti
- Yardımcı SQL fonksiyonları yaz: `is_admin()`, `is_team_member(team_id)`, `is_team_leader(team_id)`, `is_assignee(task_id)`, `is_active()`.
- `status <> 'active'` olan kullanıcı hiçbir tabloyu okuyamaz (kendi `profiles` satırı hariç).
- `tasks` SELECT: `is_admin() or is_team_member(team_id)`.
- `tasks` INSERT/DELETE: `is_admin() or is_team_leader(team_id)`.
- `tasks` UPDATE: admin/lider tüm alanlar. **Üye yalnızca** `status`, `waiting_note`, `output_note`, `output_links`, `position` alanlarını ve yalnızca `is_assignee(id)` ise güncelleyebilir. Bunu bir `update_task_as_member(...)` RPC fonksiyonu (security definer, alan kısıtlamalı) ile ya da kolon bazlı kontrol yapan bir trigger ile uygula.
- `team_members`, `profiles.is_admin`, `profiles.status`: yalnızca admin yazabilir.
- `tags`: okuma ekip üyeleri, yazma admin + o ekibin lideri.
- `notifications`: kullanıcı yalnızca kendi bildirimlerini okur/okundu işaretler.
- `task_events`: görevi görebilen okuyabilir; kimse elle yazamaz (yalnızca trigger).

## 5. Seed verisi

```
Ekipler:
- Yazılım    (slug: yazilim,    renk: mavi)
- Elektronik (slug: elektronik, renk: turuncu)
- Mekanik    (slug: mekanik,    renk: yeşil)

Etiketler:
- Yazılım:    hover, simülasyon, altyapı, diagnostik
- Elektronik: kablolama, sensör entegrasyonu
- Mekanik:    kanat mekanizması, montaj
```

Geliştirme ortamı için ayrıca birkaç sahte kullanıcı ve her durumda (özellikle "Bekliyor" — örn. "CFD verisi gelince başlayacak", "CAD verisi gelince başlayacak") örnek görevler üreten bir `seed.dev.sql` hazırla.

## 6. Sayfalar

| Yol | İçerik | Erişim |
|---|---|---|
| `/login` | Google ile giriş butonu | Herkes |
| `/pending` | "Hesabın kaptan onayını bekliyor" | Onay bekleyen |
| `/board` | Ana board (Bölüm 7) | Aktif kullanıcılar |
| `/tasks/[id]` | Görev detayı (board'da modal/drawer olarak da açılır; URL paylaşılabilir) | Görevi görebilenler |
| `/my` | **Görevlerim**: bana atanmış görevler, haftaya göre | Aktif kullanıcılar |
| `/dashboard` | Admin özet paneli (Bölüm 8) | Admin, liderler (kendi ekibi) |
| `/admin/members` | Kullanıcı onayı, ekip ataması, lider belirleme, devre dışı bırakma | Admin |
| `/settings/tags` | Ekip etiketlerini yönetme | Admin, liderler |

Üst çubukta: Vefa logosu/adı, sayfa linkleri, **bildirim zili** (okunmamış sayısı), profil menüsü.

## 7. Board

### Sütunlar
Sabit dört sütun, bu sırayla:
1. **Başlanmadı** (`not_started`)
2. **Devam Ediyor** (`in_progress`)
3. **Bekliyor** (`waiting`)
4. **Tamamlandı** (`done`)

### Filtre çubuğu (board'un üstünde)
- **Ekip:** "Tüm ekipler" / Yazılım / Elektronik / Mekanik. Kullanıcı yalnızca üyesi olduğu ekipleri görür; admin "Tüm ekipler"i de görür. Varsayılan: kullanıcı tek ekipteyse o ekip, birden fazla ekipteyse "Üyesi olduğum tüm ekipler", admin için "Tüm ekipler".
- **Hafta:** `‹ 15–21 Aralık 2026 (Hafta 51) ›` şeklinde önceki/sonraki ok tuşları + "Bu hafta" butonu + "Tüm haftalar" seçeneği. Varsayılan: bu hafta.
- **Etiket:** çoklu seçim (yalnızca seçili ekibin etiketleri; "Tüm ekipler" seçiliyse etiket filtresi ekip adıyla gruplanmış gösterilir).
- **Kişi:** atanan kişiye göre filtre + "Sadece benimkiler" kısayolu.
- Filtre durumu URL query string'inde tutulsun (`?team=yazilim&week=2026-12-14`) ki link paylaşılabilsin.

### "Tüm haftalar" görünümü
Hafta filtresi "Tüm haftalar" ise her sütunun içinde kartlar **hafta başlıklarıyla gruplanır** (en yeni hafta üstte; başlıklar katlanabilir).

### Kart (board'daki küçük görünüm)
- Başlık
- Ekip rozeti (yalnızca "Tüm ekipler" görünümünde)
- Etiketler (renkli küçük rozetler)
- Atanan kişilerin avatarları (en fazla 3 + "+N")
- Teslim tarihi; **geçmişse kırmızı**, 2 gün veya daha az kaldıysa turuncu
- "Bekliyor" sütunundaysa: ⏳ ikonuyla `waiting_note`'un ilk satırı (örn. "⏳ CFD verisi")
- "Tamamlandı" sütunundaysa: çıktı ikonu (📎) — çıktı varsa
- Kullanıcının sürükleme yetkisi olmayan kartlarda tutma imleci gösterme

### Sürükle-bırak davranışı
- Sütunlar arası sürükleme durumu değiştirir; sütun içi sürükleme sıralamayı (`position`) değiştirir.
- **"Bekliyor"a bırakınca:** küçük bir dialog açılır → "Bu görev neyi bekliyor?" (zorunlu metin) + opsiyonel "Başka bir göreve bağlı" seçici. İptal edilirse kart eski yerine döner.
- **"Tamamlandı"ya bırakınca:** dialog açılır → "Çıktı / sonuç notu" (metin) + "Link ekle" (bir veya birden fazla URL). En az biri zorunlu. Görevde zaten çıktı varsa dialog önceden dolu gelir, tek tıkla onaylanır.
- **"Bekliyor"dan çıkınca:** `waiting_note` silinmez, geçmişte kalsın diye `task_events`'e yazılır, kartta gösterilmez.
- Optimistik güncelleme yap; sunucu hata dönerse kartı geri al ve toast göster.
- **Supabase Realtime** ile board canlı güncellensin (başka biri kart taşıyınca sayfayı yenilemeden görünsün).

### Yeni görev
Admin/lider için board'da "+ Görev" butonu ve her sütunun altında hızlı ekleme. Form alanları:
- Başlık (zorunlu)
- Açıklama
- Ekip (zorunlu; lider yalnızca liderliğini yaptığı ekipleri seçebilir; board'da bir ekip filtreliyse önceden seçili gelir)
- Atananlar (çoklu seçim; **yalnızca seçili ekibin üyeleri** listelenir)
- Etiketler (yalnızca seçili ekibin etiketleri)
- Teslim tarihi
- Hafta (varsayılan: board'da seçili hafta, yoksa bu hafta)
- Başlangıç durumu (varsayılan: Başlanmadı; "Bekliyor" seçilirse bekleme notu zorunlu)

### Görev detayı (modal / drawer)
- Tüm alanlar (yetkiye göre düzenlenebilir veya salt okunur)
- **Çıktı bölümü** belirgin bir kutu olarak: sonuç notu + tıklanabilir linkler. Görev tamamlandıysa ve çıktı varsa üstte yeşil vurgu.
- **Bekleme bölümü:** durum "Bekliyor"sa sarı kutuda "Neyi bekliyor" notu + bağlı görev linki.
- **Geçmiş** sekmesi: `task_events` kronolojik listesi — "Ali Efe durumu *Devam Ediyor* → *Bekliyor* yaptı · 2 saat önce" formatında.

### Haftayı devretme
Admin/lider için board'da hafta seçiliyken "**Bitmeyenleri sonraki haftaya taşı**" butonu: o haftanın `done` olmayan görevlerini (seçili ekip filtresine göre) bir onay ekranında listeler; seçilenlerin `week_start`'ını bir sonraki haftaya alır ve `moved_week` olayı yazar.

## 8. Admin özet paneli (`/dashboard`)

Admin tüm ekipleri, lider yalnızca kendi ekip(ler)ini görür. Üstte hafta seçici (varsayılan bu hafta).

- **Ekip kartları:** her ekip için durum sayıları (Başlanmadı / Devam / Bekliyor / Tamamlandı) ve küçük bir yatay yığılmış çubuk.
- **Dikkat gerektirenler** listeleri:
  - Teslim tarihi geçmiş ve bitmemiş görevler
  - 7 günden uzun süredir "Bekliyor"da olanlar (`task_events`'ten hesapla) + neyi bekledikleri
  - Kimseye atanmamış görevler
- **Kişi bazlı yük:** her üyenin bu haftaki açık görev sayısı (basit tablo).

Bütün liste satırları görev detayını açsın.

## 9. Mobil uyum

- 768 px altında board **yatay kaydırılan sütunlar** yerine **sekmeli tek sütun** görünümüne geçsin (üstte 4 durum sekmesi, sayılarıyla).
- Mobilde sürükle-bırak yerine kart üzerinde **"Durumu değiştir"** menüsü olsun (aynı Bekliyor / Tamamlandı dialogları çalışır). Masaüstünde de bu menü bulunsun (erişilebilirlik).
- Filtre çubuğu mobilde bir "Filtreler" sheet'ine sığsın.
- Görev detayı mobilde tam ekran açılsın.

## 10. Uygulama içi bildirimler

Bildirim zili + açılır liste, okunmamışlar kalın; "Tümünü okundu işaretle". Realtime ile anında güncellenir. Tıklayınca görev açılır.

| Tetikleyici | Kime | Mesaj örneği |
|---|---|---|
| Göreve atanma | Atanan kişi | "Sana yeni görev atandı: *Hover kontrolcü testi*" |
| Teslime 24 saat kala (bitmemişse) | Atananlar | "*Kanat menteşe montajı* yarın teslim" |
| Görev "Bekliyor"dan çıktı | Atananlar | "*CFD analizi* artık beklemiyor" |
| Bağlı olunan görev tamamlandı | Bekleyen görevin atananları | "*CAD modeli* tamamlandı — *Montaj planı* başlayabilir" |
| Görev tamamlandı | Ekibin liderleri | "Ayşe *Sensör kablolaması*nı tamamladı" |

- Kullanıcının kendi eylemi kendisine bildirim üretmesin.
- "Teslime 24 saat kala" için Supabase `pg_cron` ile günde bir kez (09:00 İstanbul) çalışan bir fonksiyon; aynı görev için ikinci kez bildirim üretmesin.
- Diğer bildirimler Postgres trigger'larıyla üretilsin.

## 11. Tasarım

- Sade, açık tema, bol beyaz alan. shadcn/ui varsayılanları üzerine ekip renkleri (mavi/turuncu/yeşil) ve durum renkleri (gri / mavi / sarı / yeşil).
- Board sütun başlıklarında kart sayısı.
- Tarihler Türkçe biçimde: "18 Ara", "15–21 Aralık 2026".
- Boş durumlar için kısa yönlendirici metinler ("Bu hafta Bekliyor'da görev yok").

## 12. Proje yapısı (öneri)

```
app/
  (auth)/login, pending
  (app)/board, my, dashboard, tasks/[id], admin/members, settings/tags
components/
  board/ (Board, Column, TaskCard, FilterBar, WeekPicker, WaitingDialog, DoneDialog)
  task/  (TaskForm, TaskDetail, TaskHistory)
  ui/    (shadcn)
lib/
  supabase/ (client, server, middleware)
  week.ts     -- hafta hesapları (Pazartesi başlangıç, Europe/Istanbul)
  permissions.ts -- arayüz için yetki yardımcıları (RLS'in aynası)
  i18n/tr.ts
supabase/
  migrations/
  seed.sql
  seed.dev.sql
```

## 13. Ortam değişkenleri

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # yalnızca sunucu tarafı
INITIAL_ADMIN_EMAIL=
```

`.env.example` oluştur; gerçek değerleri asla commit'leme. README'de Google OAuth'un Supabase panelinde nasıl açılacağını ve Vercel'e nasıl yayınlanacağını adım adım yaz.

## 14. Geliştirme aşamaları

Her aşamanın sonunda uygulama çalışır durumda olmalı. Bir aşama bitmeden sonrakine geçme.

1. **Kurulum:** Next.js + Tailwind + shadcn/ui + Supabase client; lokal Supabase (`supabase start`); `.env.example`; README iskeleti.
2. **Şema ve RLS:** Tüm migration'lar, constraint'ler, trigger'lar, RLS politikaları, seed. RLS için SQL testleri (en azından: üye başka ekibin görevini göremiyor; üye kendine atanmamış kartın durumunu değiştiremiyor; üye başlığı değiştiremiyor; başka ekibin etiketi eklenemiyor; çıktısız görev `done` olamıyor).
3. **Giriş ve üye yönetimi:** Google girişi, pending akışı, ilk admin, `/admin/members`.
4. **Board (masaüstü):** Sütunlar, kartlar, filtreler (ekip/hafta/etiket/kişi), URL state, yeni görev formu, görev detayı.
5. **Sürükle-bırak ve dialoglar:** dnd-kit, Bekliyor ve Tamamlandı dialogları, optimistik güncelleme, Realtime.
6. **Haftalar:** hafta seçici, "Tüm haftalar" gruplama, "Bitmeyenleri sonraki haftaya taşı", `/my` sayfası.
7. **Geçmiş ve bildirimler:** görev geçmişi sekmesi, bildirim trigger'ları, pg_cron işi, bildirim zili.
8. **Özet paneli:** `/dashboard`.
9. **Mobil:** sekmeli board, durum değiştir menüsü, filtre sheet'i.
10. **Cila ve yayın:** boş durumlar, hata mesajları, yükleniyor durumları, Vercel yayını, README'nin tamamlanması.

## 15. Kabul kriterleri

- [ ] Yeni bir kullanıcı Google ile giriş yapınca admin onaylayana kadar hiçbir görev göremiyor.
- [ ] Admin bir kullanıcıyı birden fazla ekibe ekleyip bir ekipte lider yapabiliyor.
- [ ] Mekanik ekibi üyesi Yazılım görevlerini hiçbir yoldan (arayüz veya doğrudan API) göremiyor.
- [ ] Üye yalnızca kendisine atanmış kartları sürükleyebiliyor; başlık/açıklama/atananları değiştiremiyor.
- [ ] Lider kendi ekibine görev açabiliyor, başka ekibe açamıyor.
- [ ] Bir görev birden fazla kişiye atanabiliyor ve her biri kartı taşıyabiliyor.
- [ ] Kart "Bekliyor"a taşınınca bekleme notu soruluyor ve kartta görünüyor.
- [ ] Kart "Tamamlandı"ya çıktı notu veya link girilmeden taşınamıyor.
- [ ] Yazılım etiketi bir Mekanik görevine eklenemiyor.
- [ ] Board ekip ve haftaya göre filtrelenebiliyor; admin "Tüm ekipler"i görebiliyor; filtre linki paylaşılabiliyor.
- [ ] "Tüm haftalar" görünümünde görevler haftalara göre gruplanıyor.
- [ ] Bitmeyen görevler toplu olarak sonraki haftaya taşınabiliyor.
- [ ] Bir kullanıcı kart taşıdığında başka bir kullanıcının ekranında sayfa yenilemeden güncelleniyor.
- [ ] Göreve atanınca, teslime 24 saat kala ve bağlı görev tamamlanınca uygulama içi bildirim geliyor.
- [ ] Görev detayında kim, neyi, ne zaman değiştirdi görülebiliyor.
- [ ] Özet paneli geciken, uzun süredir bekleyen ve atanmamış görevleri listeliyor.
- [ ] Telefonda board kullanılabiliyor ve durum değiştirilebiliyor.
