# Vefa Görev Takip

İTÜ Vefa Havacılık **Transwing** projesi için hafif görev atama ve takip platformu.
Yazılım, Elektronik ve Mekanik ekipleri için haftalık görev board'u.

Spesifikasyon: [vefa-gorev-takip-spec.md](vefa-gorev-takip-spec.md) · Alınan kararlar: [DECISIONS.md](DECISIONS.md)

## Teknoloji

- Next.js 16 (App Router) + TypeScript
- Tailwind CSS 4 + shadcn/ui
- Supabase (Postgres, Auth, Realtime, RLS, pg_cron)
- @dnd-kit, date-fns / date-fns-tz (Europe/Istanbul, hafta Pazartesi başlar)

## Gereksinimler

- Node.js 20+ (geliştirmede v26 kullanıldı)
- Docker Desktop (lokal Supabase için çalışır durumda olmalı)

Supabase CLI proje bağımlılığı olarak kuruludur; `npx supabase ...` ile çalıştırılır.

## Lokal kurulum

```bash
npm install
npx supabase start          # Docker gerekir; ilk seferde imajlar iner (birkaç dakika)
npx supabase status         # URL ve anahtarları gösterir
cp .env.example .env.local  # Windows: copy .env.example .env.local
```

`.env.local` içine `npx supabase status` çıktısından şunları girin:

| Değişken | Değer |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `API_URL` (varsayılan `http://127.0.0.1:54321`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `ANON_KEY` |
| `SUPABASE_SERVICE_ROLE_KEY` | `SERVICE_ROLE_KEY` (yalnızca sunucu) |
| `INITIAL_ADMIN_EMAIL` | İlk kaptanın Google e-postası |

Ardından:

```bash
npm run dev
```

<http://localhost:3000> giriş sayfasını açar. Lokal geliştirmede seed kullanıcılarıyla
(aşağıdaki tablo) e-posta/şifre ile girebilirsiniz.
Supabase Studio: <http://127.0.0.1:54323>

### Faydalı komutlar

```bash
npm run db:reset            # migration'ları ve seed'leri baştan uygular
npm run db:test             # RLS / kural testleri (pgTAP)
npm run db:types            # lib/supabase/database.types.ts'i yeniden üretir
npx supabase stop           # lokal Supabase'i durdurur
```

## Veritabanı

- Migration'lar: [supabase/migrations/](supabase/migrations/) — şema, fonksiyon/trigger'lar, RLS
- [supabase/seed.sql](supabase/seed.sql) — ekipler ve etiketler (canlıda da kullanılır)
- [supabase/seed.dev.sql](supabase/seed.dev.sql) — **yalnızca lokal**: sahte kullanıcılar ve örnek görevler
- [supabase/tests/](supabase/tests/) — pgTAP testleri: RLS ve kurallar (`rls.test.sql`),
  bildirim trigger'ları ve teslim yaklaşıyor işi (`notifications.test.sql`)

Yetkiler tamamen veritabanında (RLS + trigger) uygulanır. Yardımcı fonksiyonlar:
`is_admin()`, `is_active()`, `is_team_member(team_id)`, `is_team_leader(team_id)`, `is_assignee(task_id)`.

### Geliştirme kullanıcıları (seed.dev.sql)

Şifre hepsi için `vefa1234`.

| E-posta | Rol |
|---|---|
| kaptan@vefa.dev | Admin (kaptan) |
| ali.efe@vefa.dev | Yazılım lideri |
| zeynep@vefa.dev | Yazılım üyesi |
| ayse@vefa.dev | Elektronik lideri + Yazılım üyesi |
| can@vefa.dev | Elektronik üyesi |
| mehmet@vefa.dev | Mekanik lideri |
| elif@vefa.dev | Mekanik + Elektronik üyesi |
| bekleyen@vefa.dev | Onay bekliyor |

> Canlı ortamda `seed.dev.sql`'i **çalıştırmayın**; yalnızca `seed.sql` uygulanmalı.

## Giriş ve ilk kaptan

- Kullanıcılar **Google ile** giriş yapar. İlk girişte hesap **onay bekliyor** durumunda
  oluşur; kaptan **Üyeler** sayfasından (`/admin/members`) onaylar ve ekiplere atar.
- `.env.local` içindeki `INITIAL_ADMIN_EMAIL` ile eşleşen hesap **ilk girişinde** otomatik
  olarak aktif kaptan olur. (Devre dışı bırakılmış bir hesap tekrar yükseltilmez.)
- **Lokal geliştirmede** giriş sayfasında ayrıca e-posta/şifre formu görünür; seed
  kullanıcılarıyla (yukarıdaki tablo) Google olmadan test edebilirsiniz. Bu form ve
  arkasındaki action canlı ortamda (`NODE_ENV=production`) devre dışıdır.

## Google OAuth

### 1. Google Cloud Console

1. <https://console.cloud.google.com> → yeni proje (ör. "Vefa Görev Takip").
2. **APIs & Services → OAuth consent screen**: User type **External**, uygulama adı,
   destek e-postası. Kapsamlar: `openid`, `email`, `profile` yeterli.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**,
   tür **Web application**:
   - **Authorized JavaScript origins**: `http://localhost:3000` ve canlı alan adı
     (ör. `https://vefa-gorev-takip.vercel.app`)
   - **Authorized redirect URIs**:
     - Canlı: `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
     - Lokal: `http://127.0.0.1:54321/auth/v1/callback`
4. Oluşan **Client ID** ve **Client secret**'ı not edin.

> Consent ekranı "Testing" modundayken yalnızca eklediğiniz test kullanıcıları
> giriş yapabilir. Takım için **Publish app** deyin (yalnızca temel kapsamlar
> kullanıldığı için Google doğrulaması gerekmez).

### 2. Supabase (canlı proje)

1. **Authentication → Sign In / Providers → Google**: etkinleştirin, Client ID ve
   secret'ı yapıştırın.
2. **Authentication → URL Configuration**:
   - **Site URL**: `https://<alan-adınız>`
   - **Redirect URLs**: `https://<alan-adınız>/auth/callback` (ve isterseniz
     `http://localhost:3000/auth/callback`)
3. Önerilen: **Providers → Email**'i kapatın. Uygulama e-posta girişini canlıda zaten
   kullanmıyor; kapatmak API üzerinden şifreli hesap açılmasını da engeller.

### 3. Lokal Supabase'de Google (opsiyonel)

Seed kullanıcılarıyla geliştirici girişi çoğu iş için yeterli. Gerçek Google
girişini lokalde denemek için:

1. Değerleri ortam değişkeni olarak verin (ya da `supabase/.env` dosyasına yazın,
   bu dosya git'e girmez):
   ```
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=...
   ```
2. [supabase/config.jsonc](supabase/config.jsonc) içinde `auth.external.google.enabled`
   zaten `true`. Bu değerler girilmezse Google butonu lokalde hata verir;
   geliştirici girişi yine çalışır.
3. `npx supabase stop` ve `npx supabase start`.

## Vercel'e yayın

Canlı ortam iki parçadan oluşur: veritabanı ve giriş için **Supabase Cloud**, Next.js
uygulaması için **Vercel**. İkisinin de ücretsiz planı bu proje için yeterli.

> Ücretsiz Supabase projesi 1 hafta hiç kullanılmazsa duraklatılır; panelden tek tıkla
> yeniden başlatılır, veri kaybolmaz.

### 1. Supabase Cloud projesi

1. <https://supabase.com/dashboard> → **New project**.
   - Bölge: **Central EU (Frankfurt)**, İstanbul'a en yakın bölge.
   - Güçlü bir veritabanı şifresi belirleyin ve saklayın.
2. Proje açılınca **Project Settings → General** sayfasındaki **Project ID**'yi
   (`<PROJECT_REF>`) not edin.

### 2. Şemayı yükleme (migration'lar)

Bilgisayarınızda, proje klasöründe:

```bash
npx supabase login                               # tarayıcıda Supabase hesabınızla onaylayın
npx supabase link --project-ref <PROJECT_REF>    # veritabanı şifresini sorar
npx supabase db push                             # supabase/migrations/ altındaki her şeyi uygular
```

`db push` tabloları, RLS politikalarını, trigger'ları, Realtime ayarını, pg_cron
eklentisini ve günlük "yarın teslim" işini birlikte kurar.

> **`--include-seed` kullanmayın.** Seed listesinde yalnızca lokal için hazırlanmış sahte
> kullanıcılar (`seed.dev.sql`) da var.

Ekipleri ve etiketleri eklemek için Supabase panelinde **SQL Editor → New query** açın,
[supabase/seed.sql](supabase/seed.sql) dosyasının içeriğini yapıştırıp **Run** deyin.
Dosya idempotent; iki kez çalıştırmak zarar vermez.

Kontrol (isteğe bağlı), SQL Editor'da:

```sql
select name from public.teams;                                   -- Yazılım, Elektronik, Mekanik
select jobname, schedule from cron.job;                          -- notify-due-soon | 0 6 * * *
select tablename from pg_publication_tables
 where pubname = 'supabase_realtime';                            -- tasks, task_assignees, task_tags, notifications
```

### 3. Supabase giriş ayarları

[Google OAuth](#google-oauth) bölümündeki 1. ve 2. adımları uygulayın: Google'ı açın,
e-posta girişini kapatın. Site URL'yi Vercel adresi belli olunca (5. adım) girin.

### 4. Vercel

Kodun bir GitHub deposunda olması en kolay yoldur.

1. Projeyi GitHub'a gönderin. `.env*` dosyaları `.gitignore`'da; gerçek anahtarlar
   depoya girmez.
2. <https://vercel.com/new> → GitHub deposunu **Import** edin. Framework otomatik olarak
   **Next.js** seçilir; derleme ayarlarını değiştirmeyin.
3. **Environment Variables** bölümüne şunları girin. Değerler Supabase panelinde
   **Project Settings → API Keys → Legacy API keys** sekmesinde:

   | Değişken | Değer |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<PROJECT_REF>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` `public` anahtarı |
   | `SUPABASE_SERVICE_ROLE_KEY` | `service_role` anahtarı. **Gizli**; Vercel'de "Sensitive" işaretleyin, başka hiçbir yere yazmayın |
   | `INITIAL_ADMIN_EMAIL` | İlk kaptanın Google e-postası |

4. **Deploy**. Bitince adres şöyle olur: `https://<proje-adı>.vercel.app`.

GitHub kullanmadan da yayınlanabilir: proje klasöründe `npx vercel` komutu aynı
adımları sorarak yükler. Ortam değişkenlerini yine Vercel panelinden girin ve
`npx vercel --prod` ile yeniden yayınlayın.

### 5. Adresleri birbirine bağlama

Vercel adresi belli olunca:

1. **Supabase → Authentication → URL Configuration**
   - **Site URL**: `https://<proje-adı>.vercel.app`
   - **Redirect URLs**: `https://<proje-adı>.vercel.app/auth/callback`
2. **Google Cloud → Credentials → OAuth client**
   - **Authorized JavaScript origins**: `https://<proje-adı>.vercel.app`
   - **Authorized redirect URIs**: `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
3. Google consent ekranı hâlâ "Testing" modundaysa **Publish app** deyin.

### 6. İlk giriş ve kontrol

1. `INITIAL_ADMIN_EMAIL` hesabıyla **Google ile giriş yap** → otomatik kaptan olursunuz.
2. Ekip üyeleri giriş yapar ve "onay bekliyor" ekranını görür. Kaptan **Üyeler**
   sayfasından onaylar, ekiplere atar, liderleri belirler.
3. Kısa kontrol listesi:
   - [ ] Giriş sayfasında yalnızca Google butonu var (geliştirici girişi yok).
   - [ ] Lider görev açabiliyor, üye kendi kartını taşıyabiliyor.
   - [ ] İki farklı tarayıcıda açık board'da kart taşıyınca diğerinde anında güncelleniyor.
   - [ ] Göreve atanan kişinin zilinde bildirim çıkıyor.

### Sonraki güncellemeler

- Kod: GitHub'a `push` → Vercel otomatik yeniden yayınlar.
- Veritabanı değişikliği: `supabase/migrations/` altına yeni dosya ekleyin, ardından
  `npx supabase db push`. Var olan migration dosyalarını değiştirmeyin.

## Proje yapısı

```
app/                 Next.js App Router sayfaları
components/ui/       shadcn/ui bileşenleri
components/layout/   Üst çubuk, menü, bildirim zili
components/board/    Board, sütun, kart, filtre çubuğu, hafta seçici, Bekliyor/Tamamlandı dialogları
components/task/     Görev formu, görev detayı, Geçmiş sekmesi, rozetler
components/dashboard/ Özet paneli hafta seçicisi
lib/tasks/           Görev sorguları (server), server action'lar, ortak tipler
lib/dashboard/       Özet paneli sorguları
lib/board-filters.ts Board filtrelerinin URL ile eşlenmesi
lib/week.ts          Hafta hesapları (Pazartesi, Europe/Istanbul) ve Türkçe tarih biçimleri
lib/supabase/        Supabase istemcileri (client, server, middleware, admin=service role)
lib/auth.ts          Oturumdaki kullanıcı, requireActiveUser/requireAdmin, ilk kaptan
lib/permissions.ts   Arayüz için yetki yardımcıları (RLS'in aynası)
lib/i18n/tr.ts       Tüm Türkçe arayüz metinleri
proxy.ts             Oturumu tazeler, oturumsuz istekleri /login'e yönlendirir
supabase/            config.jsonc, migrations/, seed.sql, tests/ (pgTAP: npx supabase test db)
```

### Bildirimler

Bildirimler veritabanında üretilir (`supabase/migrations/…_notifications.sql`):
atanma, Bekliyor'dan çıkma, bağlı görevin tamamlanması ve görev tamamlanması için
trigger'lar; "yarın teslim" için her gün 09:00 (İstanbul) çalışan `notify-due-soon`
pg_cron işi. Elle denemek için:

```sql
select public.notify_due_soon();  -- yarın teslim olan bitmemiş görevler için (tekrar üretmez)
```

## Geliştirme aşamaları

- [x] 1. Kurulum
- [x] 2. Şema ve RLS
- [x] 3. Giriş ve üye yönetimi
- [x] 4. Board (masaüstü)
- [x] 5. Sürükle-bırak ve dialoglar
- [x] 6. Haftalar
- [x] 7. Geçmiş ve bildirimler
- [x] 8. Özet paneli
- [x] 9. Mobil
- [ ] 10. Cila ve yayın: cila tamam (etiket yönetimi, yükleniyor/hata/404 sayfaları,
  güvenlik başlıkları); Vercel yayını bekliyor

## Kabul kriterleri

Spec'teki kriterler ve nasıl doğrulandıkları. pgTAP: `npm run db:test`.
Tarayıcı testleri Playwright ile gerçek arayüz üzerinden yapıldı (depoda değil).

| Kriter | Doğrulama |
|---|---|
| Yeni kullanıcı onaylanana kadar hiçbir görev göremiyor | pgTAP (RLS) + tarayıcı |
| Admin kullanıcıyı birden fazla ekibe ekleyip bir ekipte lider yapabiliyor | Tarayıcı (`/admin/members`) |
| Mekanik üyesi Yazılım görevlerini hiçbir yoldan göremiyor | pgTAP (RLS) + doğrudan API testi |
| Üye yalnızca kendine atanmış kartları taşıyabiliyor; başlık/açıklama/atanan değiştiremiyor | pgTAP + tarayıcı |
| Lider kendi ekibine görev açabiliyor, başka ekibe açamıyor | pgTAP + server action testi |
| Görev birden fazla kişiye atanabiliyor, her biri kartı taşıyabiliyor | pgTAP + tarayıcı |
| "Bekliyor"a taşınınca bekleme notu soruluyor ve kartta görünüyor | Tarayıcı (sürükleme ve menü) |
| "Tamamlandı"ya çıktı olmadan taşınamıyor | pgTAP (constraint) + tarayıcı |
| Yazılım etiketi Mekanik görevine eklenemiyor | pgTAP (trigger) + server action testi |
| Board ekip/haftaya göre filtreleniyor; admin "Tüm ekipler"i görüyor; link paylaşılabiliyor | Tarayıcı (URL query) |
| "Tüm haftalar"da görevler haftalara göre gruplanıyor | Tarayıcı |
| Bitmeyen görevler toplu olarak sonraki haftaya taşınabiliyor | Tarayıcı + yetki testi |
| Kart taşınınca başka kullanıcının ekranı yenilemeden güncelleniyor | Tarayıcı (iki oturum, Realtime) |
| Atanınca, teslime 24 saat kala ve bağlı görev bitince bildirim geliyor | pgTAP (trigger + cron fonksiyonu) + tarayıcı |
| Görev detayında kim, neyi, ne zaman değiştirdi görülüyor | Tarayıcı (Geçmiş sekmesi) |
| Özet paneli geciken, uzun süredir bekleyen ve atanmamış görevleri listeliyor | Tarayıcı (veritabanıyla karşılaştırmalı) |
| Telefonda board kullanılabiliyor ve durum değiştirilebiliyor | Tarayıcı (390 px, dokunmatik) |
