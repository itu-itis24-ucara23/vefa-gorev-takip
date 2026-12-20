# Kararlar

Spesifikasyonda belirsiz kalan noktalarda seçilen çözümler.

## Aşama 1 — Kurulum

- **Next.js 16.5 kullanıldı.** `create-next-app@latest` bu sürümü kurdu. Next 16'da
  `middleware.ts` yerine `proxy.ts` kullanılıyor; spec'teki `lib/supabase/middleware.ts`
  dosyası korundu (oturum tazeleme mantığı), kökteki `proxy.ts` onu çağırıyor.
- **`cacheComponents` ve `partialPrefetching` kapatıldı.** Şablon bunları açık getiriyor.
  Supabase oturumu her istekte cookie okuduğu için uygulamanın neredeyse tüm sayfaları
  dinamik; bu bayraklar her oturum okumasını `<Suspense>` arkasına almayı zorunlu kılıp
  fayda getirmeden karmaşıklık ekliyor.
- **Supabase CLI npm dev bağımlılığı olarak eklendi** (`npx supabase`), global kurulum gerekmez.
  CLI v3 yapılandırma dosyası `supabase/config.jsonc` (eski `config.toml` değil).
- **Lokal Supabase'de `analytics` kapatıldı** (Windows/Docker'da yavaş ve gereksiz).
  `db.health_timeout` 5 dakikaya çıkarıldı (ilk başlatmada 2 dk yetmedi).
- **Google sağlayıcısı config'te tanımlı ama kapalı.** Gerçek OAuth istemci bilgileri
  olmadan `enabled: true` lokal Supabase'i başlatmayı engelliyor. Aşama 3'te açılacak.
- **Tema:** spec açık tema istediği için Toaster `theme="light"` ile sabitlendi; karanlık
  mod desteği eklenmedi.
- **Font:** Geist, Türkçe karakterler için `latin-ext` alt kümesiyle yükleniyor.
- **Kök sayfa (`/`)** şimdilik kurulum doğrulama ekranı (Supabase bağlantı durumu).
  Aşama 3'te `/board` veya `/login`'e yönlendirecek.

## Aşama 2 — Şema ve RLS

- **Üye alan kısıtı trigger ile** (`tasks_guard_update`), RPC ile değil. Böylece istemci
  her rol için aynı `update` çağrısını yapar; yetkisiz alan değişikliği `42501` hatası verir.
- **Üye `blocked_by_task_id` alanını da değiştirebilir.** Spec'in üye alan listesinde yok,
  ama "Bekliyor" dialogu (üyeler de kullanır) "Başka bir göreve bağlı" seçicisi içeriyor.
- **Lider, görevi yalnızca liderliğini yaptığı başka bir ekibe taşıyabilir** (eski ve yeni
  ekipte lider olmalı). Ekip değişince yeni ekibe ait olmayan etiketler ve ekip üyesi
  olmayan atananlar otomatik kaldırılır.
- **`task_events.team_id` sütunu eklendi.** Görünürlük kontrolü bununla yapılıyor.
  Görev silinince kendi olayları (spec gereği `on delete cascade`) silinir; `deleted`
  olayı `task_id = null` ve `from_value = {task_id, title}` ile ekip bazında kalır.
- **`completed_at` elle set edilemez**; trigger done'a girişte `now()`, done'dan çıkınca null yapar.
- ~~İlk admin e-postası `private.app_settings` tablosundan okunur~~ → Aşama 3'te
  kaldırıldı, aşağıya bakın.
- **Profil okuma:** aktif kullanıcılar tüm profilleri görebilir (atanan avatarları,
  geçmişteki isimler için). Profilde yalnızca ad, e-posta, avatar var.
- **Bağlı görev silinirse** `blocked_by_task_id` null olur (`on delete set null`).
- **Atanan kişi ekipten çıkarılırsa** mevcut atamaları kalır (geçmiş bozulmasın);
  yeni atama yapılamaz.
- **`seed.dev.sql` config'teki `sql_paths` içinde** — `supabase db reset` lokalde ikisini
  de yükler. Canlı ortama yalnızca `seed.sql` uygulanmalı (README).
- **Tek proje:** `projects` tablosu eklenmedi; ileride `teams.project_id` eklenerek
  genişletilebilir, mevcut şema buna engel değil.
- **Geliştirme kullanıcıları e-posta + şifre ile** (`@vefa.dev`, şifre `vefa1234`)
  oluşturuldu; Google OAuth olmadan lokal test için.

## Aşama 3 — Giriş ve üye yönetimi

- **İlk kaptan uygulama tarafında atanır.** `INITIAL_ADMIN_EMAIL` Next.js ortam
  değişkeni; Postgres trigger'ı bunu okuyamaz. OAuth callback'inde (ve geliştirici
  girişinde) e-posta eşleşirse ve profil hâlâ `pending` ise service role ile
  `is_admin = true, status = 'active'` yapılır. Aşama 2'deki `private.app_settings`
  yolu tek mekanizma kalsın diye kaldırıldı.
- **Geliştirici girişi:** `NODE_ENV !== 'production'` iken giriş sayfasında e-posta/şifre
  formu. Server action canlıda ayrıca reddeder.
- **Sayfa koruması iki katmanlı:** `proxy.ts` oturumsuz istekleri `/login?next=…`'e
  yönlendirir (ucuz, DB sorgusu yok); onay durumu ve rol kontrolü sayfa/layout'ta
  `requireActiveUser()` / `requireAdmin()` ile yapılır. Server action'lar kendi
  yetkisini yeniden doğrular; asıl koruma yine RLS.
- **Admin kendi hesabının durumunu ve kaptanlığını değiştiremez** (kendini kilitlememesi
  için). Başka bir kullanıcıyı kaptan yapabilir / kaptanlığını kaldırabilir.
- **Onay ve ekip ataması ayrı işlemler.** Bekleyen kullanıcı onaylanmadan önce de
  ekiplere atanabilir; ekipsiz onaylanan kullanıcıya "Henüz bir ekibe atanmadı" uyarısı
  gösterilir.
- **"Reddet"** bekleyen kullanıcıyı `disabled` yapar (spec'te silme yok).
- **Üst çubuk yalnızca hazır sayfaları gösterir.** Görevlerim, Özet, Etiketler ve bildirim
  zili ilgili aşamalarda eklenecek. `/board` şimdilik kullanıcının ekiplerini gösteren
  geçici bir sayfa.
- **Bileşen kütüphanesi:** shadcn'in güncel "base-nova" stili Radix yerine Base UI
  kullanıyor (`render` prop'u, `nativeButton`). Bileşenler buna göre kullanıldı.

## Aşama 4 — Board (masaüstü)

- **Görev detayı iki yoldan açılır:** board'da `?task=<id>` ile sağdan açılan bir drawer,
  paylaşmak için ayrıca `/tasks/[id]` sayfası. Kart bir `<a href="/tasks/<id>">`; normal
  tıklama drawer'ı açar, yeni sekmede açma tam sayfaya gider.
- **Filtre URL'i:** `?team=<slug|all>&week=<Pazartesi>&tags=<id,id>&person=<me|none|id>`.
  `team=all` admin için "Tüm ekipler", diğerleri için "Üyesi olduğum tüm ekipler" demek
  (ikisi de "görebildiğim tüm ekipler"). Geçersiz veya yetkisiz değerler varsayılana düşer.
- **Ekip ve hafta sunucuda, etiket ve kişi filtresi istemcide uygulanır.** Etiket filtresi
  "seçili etiketlerden herhangi biri" (VEYA) mantığıyla çalışır. Kişi filtresine
  "Atanmamış" seçeneği eklendi.
- **"Tüm haftalar" seçeneği Aşama 6'da** (gruplamayla birlikte) gelecek; şimdilik hafta
  seçici önceki/sonraki/bu hafta.
- **Bekliyor ve Tamamlandı dialogları bu aşamada yazıldı**, çünkü görev detayındaki durum
  seçicisi de aynı kuralları uyguluyor. Aşama 5'te sürükle-bırak aynı dialogları kullanacak.
- **Bekleme notu silinmez:** durum Bekliyor'dan çıkınca not boş gönderilse bile sunucu
  dokunmaz; kartta gösterilmez, detayda da yalnızca Bekliyor durumunda görünür.
- **Çıktı linkleri:** şeması olmayan linke `https://` eklenir; yalnızca http(s) kabul edilir
  (`javascript:` vb. reddedilir).
- **Açıklama düz metin olarak** (satır sonları korunarak) gösterilir; markdown işlenmez.
- **Teslim tarihi rengi:** tamamlanmış görevlerde gecikme/yaklaşma rengi gösterilmez.
- **Görev oluşturma tek işlem değil:** görev, sonra atananlar ve etiketler eklenir; ikinci
  adım hata verirse (ör. başka ekibin etiketi) görev geri silinir.
- **Yazı tipi düzeltmesi:** shadcn kurulumunun `--font-sans: var(--font-sans)` satırı
  kendine referans verdiği için Geist yerine tarayıcının serif fontu çıkıyordu; Geist'e
  bağlandı.

## Aşama 5 — Sürükle-bırak ve dialoglar

- **Realtime "değişiklik sinyali" olarak kullanılır:** board `tasks`, `task_assignees` ve
  `task_tags` tablolarını dinler; bir olay gelince veriyi sunucudan (RLS altında) yeniden
  çeker (`router.refresh`, 300 ms birleştirme). Olay içeriğini doğrudan ekrana basmaktan
  daha basit ve yetki açısından güvenli. Not: Supabase silme olaylarında RLS
  uygulayamadığı için silinen görevin yalnızca id'si diğer abonelere ulaşabilir.
- **Sıralama:** komşu iki kartın `position` ortalaması (fractional indexing); en üst/alt
  için ±1000. Aynı aralığa çok sayıda ardışık bırakmada hassasiyet bitebilir; ekip
  boyutunda pratikte sorun değil, gerekirse bir "yeniden numaralandır" işi eklenebilir.
- **Optimistik güncelleme `useOptimistic` ile:** kart bırakıldığı anda yeni yerinde
  görünür; sunucu (veya ağ) hata verirse eski yerine döner ve toast gösterilir.
  Bekliyor/Tamamlandı'ya bırakılınca dialog açıkken kart hedef sütunda bekler, iptal
  edilirse geri döner.
- **Sürükleme yetkisi:** admin/lider ekibindeki tüm kartları, üye yalnızca kendisine
  atanmış kartları sürükleyebilir; diğer kartlarda tutma imleci yoktur. Yetki yine
  veritabanında da kontrol edilir.
- **Klavye ile sürükleme:** boşluk ile başlar, ok tuşlarıyla taşınır, boşluk/Enter ile
  bırakılır (Enter kartı açmaya ayrıldığı için başlatmaz). Ekran okuyucu duyuruları Türkçe.
- **Migration'ı lokal veritabanına reset yapmadan uyguladım**, çünkü reset yerel Google
  hesabını da siler. Temiz kurulumda `npx supabase db reset` aynı migration'ı çalıştırır.

## Aşama 6 — Haftalar

- **"Tüm haftalar" = `?week=all`.** Seçili ekiplerin en yeni 1000 görevi yüklenir; her
  sütunda kartlar hafta başlıklarıyla gruplanır (en yeni hafta üstte). Bir haftayı
  katlamak o haftayı **tüm sütunlarda** katlar; sütun başlığındaki sayı katlanmış kartları
  da sayar. Katlama durumu yalnızca sayfa açıkken tutulur (URL'e yazılmaz).
- **Tüm haftalar görünümünde sürükleme kartın haftasını değiştirmez;** sıralama yalnızca
  kendi haftasının kartları arasında yapılır. Başka haftanın kartının üstüne bırakılırsa
  kart kendi hafta grubunun sonuna gider.
- **Sürükleme hedefi imleçe göre bulunur** (imlecin altındaki kart, yoksa sütun). Uzun
  sütunlarda kartın köşelerine göre hesaplamak yanlış sütunu seçiyordu.
- **Haftayı devretme:** yalnızca belirli bir hafta seçiliyken ve seçili ekiplerden en az
  birini yöneten (admin/lider) kullanıcıya görünür. Listede yalnızca kullanıcının
  yönettiği ekiplerin bitmemiş görevleri vardır (etiket/kişi filtresi uygulanmaz, ekip
  filtresi uygulanır); hepsi varsayılan olarak seçili gelir. Görevin durumu ve sırası
  korunur, yalnızca `week_start` bir hafta ileri alınır.
- **Görevlerim (`/my`):** bana atanmış görevler hafta hafta (en yeni üstte), hafta içinde
  duruma göre sıralı. Tamamlananlar soluk gösterilir ve gizlenebilir. Satır görev sayfasını
  açar; sayfa Realtime ile güncellenir.

## Aşama 7 — Geçmiş ve bildirimler

- **Geçmiş sekmesi** görev detayında (board drawer'ı ve tam sayfa) "Ayrıntılar"ın yanında.
  Olaylar eskiden yeniye sıralı; "Ali Efe durumu *Devam Ediyor* → *Bekliyor* yaptı · 2 saat
  önce" biçiminde. Bir haftadan eski olaylarda göreli zaman yerine tarih yazılır. Bekliyor'a
  girerken yazılan ve Bekliyor'dan çıkarken geride kalan bekleme notu olayın altında
  gösterilir. Eylemi yapan bilinmiyorsa (seed, sunucu işi) "Sistem" yazılır.
- **Bildirim türleri:** şemadaki dört tür korunur. "Görev Bekliyor'dan çıktı" ve "Bağlı
  olunan görev tamamlandı" ikisi de `unblocked` türüyle yazılır; mesajları farklıdır.
- **Görev tamamlandı → ekibin liderleri.** Kaptan (admin) ekipte lider değilse bu bildirimi
  almaz.
- **Bağlı görev tamamlandı** yalnızca hâlâ Bekliyor'da olan bağlı görevlerin atananlarına
  gider.
- **Kendi eylemi bildirim üretmez:** eylemi yapan kişi (`auth.uid()`) alıcılardan çıkarılır.
  Aktif olmayan kullanıcılara bildirim yazılmaz.
- **Yarın teslim (pg_cron):** pg_cron saatleri UTC'dir; İstanbul yıl boyu UTC+3 olduğu için
  iş `0 6 * * *` (09:00 İstanbul) çalışır. Teslim tarihi İstanbul'a göre yarın olan,
  bitmemiş görevlerin atananlarına yazılır. Aynı görev + kişi için ikinci kez üretilmemesi
  kısmi unique index ile garanti edilir (`notifications_due_soon_once`); teslim tarihi
  sonradan değişse de tekrar bildirim gelmez.
- **Bildirim fonksiyonları API'den çağrılamaz** (`notify_user`, `notify_due_soon` için
  `execute` yetkisi kaldırıldı); bildirimler yalnızca trigger'lar ve cron tarafından yazılır.
- **Zil:** son 30 bildirim ve okunmamış sayısı. Tıklayınca bildirim okundu işaretlenir ve
  görev sayfası (`/tasks/[id]`) açılır. Liste Realtime ile anında güncellenir.
- **Realtime aboneliği oturum anahtarıyla açılır.** Tarayıcı istemcisi oturumu yüklemeden
  kanala katılırsa abonelik anonim rolle açılıyor ve filtreli abonelik reddediliyordu. Artık
  önce oturum anahtarı Realtime bağlantısına veriliyor (`lib/supabase/realtime.ts`). Board
  aboneliği de aynı yardımcıyı kullanır.
## Aşama 8 — Özet paneli

- **Erişim:** admin tüm ekipleri, lider yalnızca liderliğini yaptığı ekipleri görür (başka
  bir ekipte üye olması o ekibi panele eklemez). Üye `/dashboard`'a girerse board'a
  yönlendirilir; üst çubukta "Özet" linki yalnızca admin/lidere görünür. Veriler yine RLS
  ile okunur.
- **Hafta seçici yalnızca ekip kartlarını ve kişi yükünü etkiler.** "Dikkat gerektirenler"
  listeleri tüm haftalardaki bitmemiş görevlerden hesaplanır, çünkü gecikmiş veya uzun
  süredir bekleyen bir görev çoğu zaman geçmiş bir haftada kalmıştır. Bu, listenin
  üstünde yazılıdır.
- **Teslim tarihi geçmiş:** bitmemiş ve teslim tarihi İstanbul'a göre bugünden önce olan
  görevler, en eski teslim tarihi üstte.
- **7 günden uzun süredir bekleyen:** görevin en son Bekliyor'a girdiği an `task_events`'ten
  bulunur (durumu `waiting` yapan son `status_changed`, yoksa `waiting` olarak oluşturulduğu
  `created` olayı, o da yoksa görevin oluşturulma zamanı). Gün farkı İstanbul takvim
  günüyle hesaplanır; 7'den büyükse listelenir. En uzun bekleyen üstte.
- **Kimseye atanmamış:** bitmemiş ve hiç atananı olmayan görevler.
- **Kişi bazlı yük:** gösterilen ekiplerin aktif üyeleri (devre dışı üyeler yalnızca açık
  görevleri varsa), seçili haftadaki açık görev sayısı duruma göre ayrılmış olarak;
  çoktan aza sıralı. Kişiye tıklamak board'u o kişi ve hafta filtresiyle açar.
- **Liste satırları** görev sayfasını (`/tasks/[id]`) açar. Ekip adına tıklamak board'u o
  ekip ve haftayla açar. Panel Realtime ile güncellenir.
- **Çubuk grafik** durum renklerini kullanır (gri / mavi / sarı / yeşil); ekran okuyucu için
  sayılar `aria-label` ile verilir.
## Aşama 9 — Mobil

- **Kırılım 768 px (Tailwind `md`).** Altında board tek sütun; üstte dört durum sekmesi var,
  her birinde kart sayısıyla. Sekme seçimi CSS ile yapılır (sütunlar DOM'da kalır,
  seçili olmayanlar gizlenir); böylece ilk çizimde düzen kayması olmaz. Açılışta
  "Başlanmadı" sekmesi seçili gelir; seçim URL'e yazılmaz.
- **Mobilde sürükle-bırak kapalı.** Ekran genişliği JavaScript ile ölçülür. Kartlarda
  tutma imleci yoktur ve dokunarak kaydırma serbesttir.
- **"Durumu değiştir" menüsü** her kartın sağ üstünde, masaüstünde de. Yalnızca kartı
  taşıyabilen kişiye (admin, ekip lideri, atanan üye) görünür. Kart hedef durumun sonuna
  eklenir; "Tüm haftalar" görünümünde kendi haftasının sonuna. Bekliyor / Tamamlandı için
  sürüklemedeki dialoglar açılır. Menüden yapılan değişiklikte başarı bildirimi
  gösterilir, çünkü mobilde kart başka sekmeye geçip gözden kaybolur. Menü düğmesi kart
  linkinin dışında durur, çünkü link içinde düğme geçersiz HTML olurdu. Klavyede karttan
  sonra Tab ile menüye ulaşılır.
- **Filtreler:** mobilde filtre çubuğu yerine "Filtreler" düğmesi var; filtre bölümü alttan
  açılan bir sheet'te alt alta gösterilir. Düğmede etkin etiket/kişi filtresi sayısı,
  yanında kısa bir özet ("Yazılım · Hafta 51") görünür. Sheet içindeki değişiklikler
  tarayıcı geçmişine ayrı adımlar olarak eklenmez.
- **Görev detayı** 768 px altında tam ekran açılır (masaüstünde sağda en fazla 36rem).
- **Üst çubuk:** mobilde sayfa linkleri, geçerli sayfanın adını gösteren bir açılır menüye
  toplanır.
## Aşama 10 — Cila (yayın öncesi)

- **Etiket yönetimi (`/settings/tags`)** spec'in sayfa listesinde vardı ama hiçbir aşamada
  ayrıca anılmadığı için bu aşamada eklendi. Admin tüm ekiplerin, lider yalnızca
  liderliğini yaptığı ekiplerin etiketlerini ekler, yeniden adlandırır, rengini değiştirir
  ve siler. Yetki `tags` tablosunun RLS politikalarındadır. Ad baştaki/sondaki ve tekrarlı
  boşluklardan temizlenir, en fazla 40 karakter olur; aynı ekipte aynı ad reddedilir.
  Renk 12 renklik bir paletten seçilir ya da renksiz bırakılır. Silme onayında etiketin kaç
  görevden kaldırılacağı yazar; görevlerin kendisi silinmez.
- **Yükleniyor durumları:** board için sütun iskeleti, diğer sayfalar için genel liste
  iskeleti (`loading.tsx`). Board içindeki filtre ve hafta değişimlerinde eski içerik
  soluklaşarak kalır, iskelet yalnızca sayfaya ilk girişte görünür.
- **Hata durumları:** uygulama sayfalarında hata olursa üst çubuk yerinde kalır, içerikte
  "Tekrar dene" ve "Board'a dön" gösterilir. Sunucu hatalarında kullanıcıya ayrıntı değil,
  loglarla eşleştirmek için kısa bir hata kodu (`digest`) gösterilir. Bilinmeyen adresler
  için Türkçe 404 sayfası, kök layout hatası için ayrı bir `global-error` var.
- **Sekme başlıkları:** "Board · Vefa Görev Takip" biçiminde.
- **Güvenlik başlıkları:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy`, `Permissions-Policy`; `X-Powered-By` kapalı. Content-Security-Policy
  eklenmedi: Supabase'e (REST + Realtime websocket) ve Google avatarlarına izin veren bir
  politika ortam başına adres gerektirir; yanlış ayar girişi veya canlı güncellemeyi
  bozabilir. İleride canlı adres kesinleşince eklenebilir.
- **Canlı modda doğrulama:** `next build && next start` ile giriş sayfasında yalnızca
  Google butonunun göründüğü, geliştirici girişinin gizli olduğu ve başlıkların geldiği
  kontrol edildi.
- **Yayın:** README'de Supabase Cloud (Frankfurt) + Vercel adımları yazıldı.
  `db push --include-seed` kullanılmaz (sahte kullanıcılar canlıya gitmesin);
  `seed.sql` SQL Editor'dan elle çalıştırılır.