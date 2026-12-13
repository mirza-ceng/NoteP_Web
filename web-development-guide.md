# NoteP — JS/TS Web Önyüz Geliştirme Rehberi (Faz Bazlı Uygulama Planı)

Bu rehber, mevcut Flutter kod tabanından çıkarılan tüm iş kurallarını, veri sözleşmelerini ve onaylanan mimari kararları temel alarak **NoteP Web** uygulamasını faz faz inşa etmek için hazırlanmıştır.

---

## 0. Sabitlenen Mimari Kararlar ve Tasarım Çerçevesi

### 0.1. Teknoloji Yığını ve Dizin
- **Hedef Klasör:** `./web-app/` *(Kök dizindeki Flutter `web/` klasörüne dokunulmaz.)*
- **Çekirdek:** Vite + React + TypeScript
- **Stil & UI:** Tailwind CSS (+ ikonlar için `lucide-react`, bildirimler için hafif toast yapısı ör. `sonner`)
- **Yönlendirme:** React Router (`react-router-dom`)
- **Sunucu State & Önbellek:** TanStack Query (`@tanstack/react-query`)
- **İstemci State:** React Context (Auth oturumu için) + hafif store/hook (AI Asistan aktif sohbet ve seçili bağlam notları için)

### 0.2. Onaylanan İş ve UX Kararları
1. **Dosya Ekleri (`Attachments`) — Hibrit Strateji:**
   - Not detayında önce `GET /api/pages/{pageId}/attachments` çağrılır.
   - Sunucu `200 OK` dönerse gelen liste kullanılır; `404` veya `405` dönerse kullanıcıya hata gösterilmeden sessizce oturum içi yerel ek listesine (`state`) düşülür.
   - Her ekli dosya satırında `fileUrl` üzerinden **Yeni Sekmede Aç / İndir** aksiyonu bulunur.
2. **`401` vs `403` Ayrımı:**
   - **`401 Unauthorized`:** `localStorage` içindeki `jwt_token` ve tüm Query önbelleği temizlenir, kullanıcı otomatik olarak `/login` rotasına yönlendirilir (*"Oturum süresi doldu. Lütfen tekrar giriş yapın."*).
   - **`403 Forbidden`:** Oturum **kapatılmaz**; backend yanıtındaki `error` mesajı kullanıcıya toast bildirimi olarak gösterilir.
3. **Ön Yüz Sahiplik (Yetki) Kontrolü:**
   - Oturum açıldığında veya uygulama `jwt_token` ile başlatıldığında `GET /api/auth/me` çağrılarak aktif kullanıcı (`currentUser`) yüklenir.
   - Bir notun sahibi aktif kullanıcı değilse (`page.ownerId !== currentUser.id`), arayüz salt-okunur moda geçer: **Düzenle**, **Sil**, **Gruba Ekle / Gruptan Çıkar** ve **Dosya Yükle / Sil** kontrolleri gizlenir.
4. **Not Detay Sayfası Aksiyonları:**
   - Not sahibine detay ekranında doğrudan **Düzenle** ve **Sil** butonları sunulur.
   - Not zaten bir gruptaysa (`page.groupId !== null`) menüde/aksiyonlarda *"Gruba Ekle"* gizlenir, yalnızca **"Gruptan Çıkar"** gösterilir.

### 0.3. `frontend-design` Skill Entegrasyon Notu
- Görsel tasarım, renk paleti, tipografi ve masaüstü yerleşim düzeni **serbesttir**; `frontend-design` skill'i ile sıradan şablonlardan uzak, karakterli ve rafine bir arayüz (ör. sıcak kağıt-mürekkep dokulu *Editorial / Studio Workspace* estetiği) hedeflenmelidir.
- **Kırmızı Çizgi:** Estetik tercihler yapılırken üretkenlik (uzun not okuma/yazma konforu, hızlı erişim, net kontrast) korunmalı; bu rehberdeki **endpoint yolları, JSON alan adları (`eMail`, `surName` vb.), karakter sınırları ve validasyon kuralları** birebir uygulanmalıdır.

---

## Faz 1: Proje Kurulumu, Tasarım Sistemi ve Altyapı İskeleti

### Amaç
`web-app/` altında derlenebilir Vite + React + TypeScript + Tailwind projesini kurmak, tasarım token'larını (tipografi, renkler, yüzeyler) ve tüm fazlarda tekrar kullanılacak temel UI atomlarını oluşturmak.

### Yapılacaklar
1. **Proje Oluşturma ve Paketler:**
   - `web-app/` dizininde Vite (`react-ts`) kurulumu.
   - Paketlerin eklenmesi: `react-router-dom`, `@tanstack/react-query`, `lucide-react`, `sonner` (veya eşdeğer toast bileşeni), `tailwindcss` ve ilgili Vite/PostCSS eklentileri.
2. **Ortam Değişkenleri (`web-app/.env` ve `src/config/env.ts`):**
   - `VITE_API_BASE_URL=https://notep.onrender.com` (yerel Spring Boot testi için `http://localhost:8081` ile değiştirilebilir yapı).
3. **Tasarım Sistemi ve Ortak UI Bileşenleri (`src/components/ui/`):**
   - Belirgin başlık/gövde font eşleşmesi ve CSS değişkenleri (`index.css`).
   - Temel bileşenler: `Button` (loading spinner destekli), `Input` (şifre göster/gizle destekli), `Textarea` (karakter sayacı destekli), `Badge/Chip`, `Modal`, `ConfirmDialog` (not/dosya/sohbet silme, gruptan ayrılma, çıkış onayları için), `Spinner / Skeleton`, `EmptyState`, `ErrorState` (*"Tekrar Dene"* aksiyonlu).
4. **Kök Sağlayıcılar (`src/main.tsx`, `src/App.tsx`):**
   - `QueryClientProvider`, `BrowserRouter` ve global `Toaster` kurulumu.

### Faz 1 Doğrulama Kriterleri (Definition of Done)
- `npm run dev` ve `npm run build` (`tsc -b && vite build`) sıfır hatayla çalışır.
- Temel UI bileşenleri hem masaüstü hem mobil genişlikte taşma olmadan render edilir.

---

## Faz 2: Veri Sözleşmeleri, Merkezi HTTP İstemcisi ve API Katmanı

### Amaç
Backend ile konuşan tüm veri tiplerini, özel yanıt istisnalarını yöneten HTTP istemcisini, 4 servis modülünü ve form doğrulama yardımcısını UI'dan bağımsız olarak tamamlamak.

### Yapılacaklar
1. **TypeScript Veri Modelleri (`src/types/api.ts`):**
   - **Dikkat Edilecek Alan Adları:** `eMail` ve `surName` (büyük `M` ve `N` korunacak!).
   - İstekler:
     - `UserRegisterRequest`: `{ name: string; surName: string; eMail: string; password: string }`
     - `UserLoginRequest`: `{ eMail: string; password: string }`
     - `UserPasswordUpdateRequest`: `{ password: string }`
     - `PageRequest`: `{ title: string; content: string }`
     - `GroupCreateRequest`: `{ name: string; password: string }`
     - `GroupJoinRequest`: `{ groupName: string; password: string }`
     - `GroupPasswordUpdateRequest`: `{ password: string }` *(Yalnızca grup yöneticisi `PUT /api/groups/{id}/password` ile çağırabilir.)*
     - `ChatRequest`: `{ message: string; pageIds?: number[]; conversationId?: number }` *(Boş dizi veya `null` ise ilgili anahtar JSON gövdesine eklenmemeli.)*
   - Yanıtlar:
     - `UserResponse`: `{ id: number; name: string; surName: string; eMail: string }`
     - `PageResponse`: `{ id: number; title: string; content: string; groupId: number | null; ownerId: number; ownerName: string }`
     - `AttachmentResponse`: `{ id: number; fileName: string; fileUrl: string; fileType: string; fileSize: number; createdTime: string }`
     - `GroupResponse`: `{ id: number; name: string; members: UserResponse[]; pages: PageResponse[] }`
     - `ChatResponse`: `{ conversationId: number | null; response: string }`
     - `ConversationSummaryResponse`: `{ id: number; title: string; createdDate: string }`
     - `ChatMessageResponse`: `{ id: number; role: 'USER' | 'ASSISTANT'; content: string; createdDate: string }`
     - `ApiMessageResponse`: `{ message: string }`

2. **Merkezi HTTP İstemcisi (`src/api/httpClient.ts`):**
   - `localStorage.getItem('jwt_token')` varsa `Authorization: Bearer <token>` başlığını otomatik ekler.
   - **3 Kritik İstisna Desteği:**
     1. **Düz Metin Yanıt (`responseType: 'text'`):** `POST /api/auth/login` düz metin JWT döndürür; önce `res.text()` okunur, eğer `{` ile başlıyorsa JSON fallback (`token` / `accessToken`) uygulanır.
     2. **Boş Gövde (`204 No Content`):** `DELETE /api/chat/conversations/{id}` yanıtında `res.status === 204` veya `content-length === '0'` ise JSON parse edilmeden dönülür.
     3. **Dosya Yükleme (`FormData`):** Gövde `FormData` örneğiyse `Content-Type: application/json` başlığı **eklenmez** (tarayıcının `multipart/form-data; boundary=...` üretmesi sağlanır).
   - **Hata Yönetimi (`ApiError` sınıfı):**
     - Yanıt gövdesinden `data.error ?? data.message ?? 'Bilinmeyen hata'` okunur.
     - `status === 401`: Global `auth:unauthorized` olayı tetiklenir ve `'Oturum süresi doldu. Lütfen tekrar giriş yapın.'` fırlatılır.
     - `status === 403`: Oturum kapatılmaz; backend `error` mesajı korunarak fırlatılır.
     - Ağ / timeout hatalarında Türkçe bağlantı mesajı üretilir.

3. **API Servis Modülleri (`src/api/`):**
   - `authApi.ts`: `register`, `login`, `getMe`, `updatePassword`
   - `pagesApi.ts`: `getMyPages`, `createPage`, `updatePage`, `deletePage`, `addPageToGroup`, `removePageFromGroup`, `getAttachments` *(hibrit 404/405 yakalayıcılı)*, `uploadAttachment`, `deleteAttachment`
   - `groupsApi.ts`: `getMyGroups`, `getGroup`, `createGroup`, `joinGroup`, `leaveGroup`, `updateGroupPage`, `updateGroupPassword`
   - `chatApi.ts`: `sendMessage`, `getConversations`, `getConversationMessages`, `deleteConversation`
   - `queryKeys.ts`: Tüm TanStack Query anahtarlarının merkezi tanımı.

4. **Validasyon ve Format Yardımcıları (`src/utils/validators.ts`, `src/utils/formatters.ts`):**
   - Validasyonlar:
     - E-posta: `trim` sonrası boş olamaz, `@` içermeli, kayıtta `<= 100` karakter.
     - Şifre (Auth/Profil): Boş olamaz, `>= 6` karakter (kayıt ve profilde `<= 100`).
     - Ad / Soyad: `trim` sonrası boş olamaz, `<= 50` karakter.
     - Not Başlığı: `trim` sonrası boş olamaz, `<= 100` karakter.
     - Not İçeriği: `trim` sonrası boş olamaz, `<= 10000` karakter.
     - Grup Adı: `trim` sonrası boş olamaz. Grup Şifresi: Boş olamaz (şifre güncelleme/sıfırlamada `4..100` karakter + istemci taraflı tekrar eşleşme kontrolü).
     - Dosya Boyutu: `file.size <= 10 * 1024 * 1024` (10 MB).
   - Formatlayıcılar:
     - `formatFileSize(bytes)`: `B`, `KB` (1 ondalık), `MB` (1 ondalık).
     - `formatConversationDate(isoString)`: Bugün `HH:mm`, dün `Dün`, aksi halde `G.A.YYYY`.
     - `formatMessageTime(isoString)`: `HH:mm`.

### Faz 2 Doğrulama Kriterleri
- Tüm servis fonksiyonları katı TypeScript kontrolünden (`tsc --noEmit`) hatasız geçer.
- `login` düz metin yanıtı, `204` boş yanıtı ve `FormData` başlık davranışı birim düzeyinde doğrulanır.

---

## Faz 3: Kimlik Doğrulama (`Auth`) ve Uygulama Kabuğu (`AppLayout`)

### Amaç
Oturum yaşam döngüsünü (`jwt_token` + `/api/auth/me`), korumalı/misafir rotaları, Giriş/Kayıt ekranlarını ve masaüstü/mobil uyumlu ana çalışma alanı kabuğunu kurmak.

### Yapılacaklar
1. **Auth Context / Sağlayıcı (`src/features/auth/AuthContext.tsx`):**
   - İlk yüklemede `localStorage`'dan `jwt_token` okur.
   - Token varsa `GET /api/auth/me` sorgusuyla `currentUser` (`UserResponse`) verisini çeker.
   - `login(email, password)`: Token'ı kaydeder ve `/api/auth/me` verisini yükler.
   - `logout()`: Token'ı siler, `queryClient.clear()` çağırır ve `/login`'e yönlendirir.
   - `httpClient` tarafından yayılan `auth:unauthorized` (`401`) olayını dinleyerek otomatik `logout()` uygular.
2. **Rota Koruyucular (`ProtectedRoute.tsx`, `GuestRoute.tsx`):**
   - Oturum kontrol edilirken tam ekran zarif yükleme durumu.
   - Oturumsuz kullanıcıları `/login`'e, oturumlu kullanıcıları `/login` ve `/register`'dan `/notes`'a yönlendirme.
3. **Giriş ve Kayıt Sayfaları (`LoginPage.tsx`, `RegisterPage.tsx`):**
   - `LoginPage` (`/login`): E-posta (`trim`) ve şifre formu, hata bildirimi, `/register` geçiş bağlantısı.
   - `RegisterPage` (`/register`): Ad, Soyad, E-posta, Şifre, Şifre Tekrar formu. Başarılı kayıtta *"Kayıt başarılı! Şimdi giriş yapabilirsiniz."* bildirimi gösterip **otomatik giriş yapmadan** `/login`'e yönlendirir.
4. **Ana Uygulama Kabuğu (`AppLayout.tsx`):**
   - Masaüstünde sol sabit kenar çubuğu (`Notlar`, `Gruplar`, `Asistan`, `Profil` navigasyon linkleri, alt kısımda aktif kullanıcı adı/e-postası ve onaylı hızlı çıkış butonu).
   - Mobil/tablet görünümde duyarlı navigasyon barı.

### Faz 3 Doğrulama Kriterleri
- Kayıt → Giriş → Sayfa yenileme (`F5` sonrası oturumun ve `currentUser` bilgisinin korunması) → Çıkış akışı eksiksiz çalışır.
- Geçersiz token durumunda (`401`) uygulama takılı kalmadan `/login` ekranına düşer.

---

## Faz 4: Kişisel Notlar, Not Detayı ve Dosya Ekleri (`Attachments`)

### Amaç
Not listeleme, oluşturma/düzenleme/silme, notu gruba bağlama/çıkarma ve 10 MB limitli dosya eki yükleme/indirme/silme akışlarını tamamlamak.

### Yapılacaklar
1. **Not Listesi Sayfası (`NotesListPage.tsx` — `/notes`):**
   - `GET /api/pages/my-list` sorgusu; yükleniyor (skeleton), boş (*"Henüz notunuz yok"* + *"İlk Notu Oluştur"* CTA) ve hata (*"Tekrar Dene"*) durumları.
   - Her not kartında: Başlık, içerik özeti (3 satır kırpma), `groupId !== null` ise `"Grupta"` rozeti, hızlı **Düzenle** ve onay diyaloglu **Sil** aksiyonları.
2. **Not Oluşturma ve Düzenleme Sayfası (`NoteFormPage.tsx` — `/notes/new`, `/notes/:pageId/edit`):**
   - Başlık (`max 100`) ve İçerik (`max 10000`) alanları, anlık karakter sayacı ve validasyon mesajları.
   - Gönderimde `title.trim()` ve `content.trim()` uygulanır.
   - Başarılı kayıtta `['pages', 'my-list']` (ve varsa grup sorguları) invalidate edilir ve ilgili sayfaya dönülür.
3. **Not Detay Sayfası (`NoteDetailPage.tsx` — `/notes/:pageId`):**
   - Tekil `GET /api/pages/{id}` endpoint'i bulunmadığından veriyi `['pages', 'my-list']` sorgusundan (veya grup sayfasından geçildiyse router `state` / grup önbelleğinden) çözümler.
   - `isOwner = page.ownerId === currentUser?.id` kontrolü:
     - **Sahipse:** **Düzenle** butonu, onaylı **Sil** butonu; `page.groupId === null` ise **"Gruba Ekle"** butonu, `page.groupId !== null` ise **"Gruptan Çıkar"** butonu.
     - **Sahip değilse:** Salt-okunur başlık, yazar adı (`ownerName`) ve içerik görünümü.
   - `"Grupta"` rozetine tıklandığında `/groups/${page.groupId}` sayfasına gider.
   - **Gruba Ekle Modalı:** Tıklandığında `GET /api/groups/my-groups` çeker; kullanıcının grubu yoksa *"Hiç grubunuz yok. Önce bir grup oluşturun veya katılın."* uyarısı gösterir, varsa seçilen gruba `PUT /api/pages/{pageId}/add-to-group/{groupId}` gönderir ve önbelleği günceller.
4. **Dosya Ekleri Bölümü (`AttachmentSection.tsx`):**
   - Hibrit yükleme (`GET /api/pages/{pageId}/attachments` → `404/405` durumunda yerel oturum listesi).
   - Yalnızca `isOwner` ise **Dosya Ekle (max 10MB)** butonu görünür; tek dosya seçilir, `> 10MB` ise API çağrılmadan hata gösterilir.
   - Dosya satırında MIME tipine göre ikon (`image/*`, `application/pdf`, diğer), boyut (`formatFileSize`), `fileUrl` varsa **Aç / İndir** bağlantısı (`target="_blank" rel="noopener noreferrer"`) ve `isOwner` için onaylı **Sil** aksiyonu yer alır.

### Faz 4 Doğrulama Kriterleri
- Not oluşturma, düzenleme, silme, gruba ekleme ve gruptan çıkarma işlemleri sonrasında sayfa yenilemeye gerek kalmadan hem liste hem detay görünümü güncel kalır.
- 10 MB üstü dosya seçildiğinde istemci tarafında engellenir; geçerli dosya yüklendiğinde listede görünür, açılabilir ve silinebilir.

---

## Faz 5: Gruplar ve İşbirlikçi Grup Notları

### Amaç
Şifreli çalışma grubu oluşturma, grup adıyla katılma, gruptan ayrılma, grup üyelerini/notlarını görüntüleme ve grup içi not düzenleme kurallarını uygulamak.

### Yapılacaklar
1. **Gruplar Listesi Sayfası (`GroupsListPage.tsx` — `/groups`):**
   - `GET /api/groups/my-groups` ile grup kartları (grup baş harfi avatarı, grup adı, `"X üye, Y not"` özeti).
   - Üst aksiyonlar: **Grup Oluştur** ve **Gruba Katıl** (modal veya alt rota).
   - Kart aksiyonu: Onay diyaloglu **Gruptan Ayrıl** (`DELETE /api/groups/{id}`).
2. **Grup Oluşturma & Gruba Katılma (`CreateGroupModal.tsx`, `JoinGroupModal.tsx`):**
   - Oluşturma: `name` (`trim`) + `password` → `POST /api/groups/create`.
   - Katılma: **`groupName` (`trim`) + `password`** → `POST /api/groups/join` *(ID değil, grup adı kullanılır)*.
   - Başarıda `['groups', 'my-groups']` invalidate edilir.
3. **Grup Detay Sayfası (`GroupDetailPage.tsx` — `/groups/:groupId`):**
   - `GET /api/groups/{id}` ile grup başlığı, üyeler listesi (`name surName`, `eMail`) ve grup notları listesi (`title`, `ownerName`).
   - Grup notu aksiyonları:
     - **Görüntüle:** Her üye için açıktır (`/notes/${page.id}` rotasına `state: { page }` ile geçer).
     - **Düzenle:** Yalnızca `page.ownerId === currentUser?.id` ise görünür; `/groups/${groupId}/pages/${page.id}/edit` rotasına yönlendirir.
   - **Grup Şifresini Güncelle / Sıfırla (`UpdateGroupPasswordModal.tsx`):**
     - Yalnızca `group.ownerId === currentUser?.id` koşulu sağlandığında grup detay ekranında **"Grup Şifresini Güncelle"** butonu gösterilir (diğer üyeler görmez; yetkisiz isteklerde backend `403` döner).
     - Eski şifre istenmez; `Yeni Grup Şifresi` (`4..100` karakter) ve `Yeni Grup Şifresi Tekrar` (eşleşme kontrolü) ile `PUT /api/groups/{id}/password` (`{ password }`) çağrılır.
     - Mevcut üyeler etkilenmez; yeni şifre yalnızca bundan sonra `POST /api/groups/join` ile katılacak yeni kullanıcılar için geçerlidir. Başarıda backend `message` bildirimi gösterilir, form temizlenip modal kapatılır.
4. **Grup Notu Düzenleme Modu (`NoteFormPage.tsx` — `/groups/:groupId/pages/:pageId/edit`):**
   - Formun üstünde *"Grup notu düzenleniyor"* bilgi etiketi gösterilir.
   - Kayıtta kişisel endpoint yerine `PUT /api/groups/{groupId}/pages/{pageId}` çağrılır.
   - Başarıda `['groups', groupId]`, `['groups', 'my-groups']` ve `['pages', 'my-list']` sorgularının tamamı invalidate edilir.

### Faz 5 Doğrulama Kriterleri
- Grup oluşturma, grup adıyla katılma ve ayrılma akışları çalışır.
- Grup detayında kullanıcı kendi notlarında "Düzenle" seçeneğini görürken, başka üyelerin notlarını yalnızca salt-okunur görüntüleyebilir.

---

## Faz 6: Yapay Zeka Asistanı (`Chat`) ve Bağlam (`Context`) Yönetimi

### Amaç
Notları bağlam olarak seçebilen, konuşma geçmişini yöneten ve optimistik mesajlaşma destekleyen masaüstü/mobil uyumlu AI Asistan çalışma alanını kurmak.

### Yapılacaklar
1. **İki Bölmeli Asistan Yerleşimi (`AssistantPage.tsx` — `/assistant`, `/assistant/:conversationId?`):**
   - **Sol Panel (`ConversationSidebar`):** Masaüstünde sabit açık, mobilde çekmece (drawer) olarak açılır. `GET /api/chat/conversations` listesini (`title`, `formatConversationDate`), **Yeni Sohbet (`+`)** butonunu ve her satırda onaylı **Sohbeti Sil** ikonunu barındırır.
   - **Sağ Ana Alan:** Üst barda seçili bağlam göstergesi (`"X not"` rozeti), **Not Seç (Bağlam)** butonu, **Yeni Sohbet** ve **Sohbeti Temizle** aksiyonları; ortada mesaj balonları (`MessageBubble`) veya boş durum ekranı; altta çok satırlı mesaj kutusu (`Enter` ile gönder, `Shift+Enter` ile alt satır).
2. **Bağlam Not Seçici Modal (`PageContextModal.tsx`):**
   - Açıldığında `GET /api/pages/my-list` verisini listeler; çoklu seçim (checkbox) yapılabilir.
   - Onay butonunda seçim yoksa `"Bağlam Yok"`, varsa `"X Not Seçildi"` yazar; *"İptal"* mevcut seçimi değiştirmez.
3. **Sohbet Durumu ve Mesaj Gönderim Mantığı (`useChatSession` / `chatStore`):**
   - Sekmeler/sayfalar arasında gezinirken seçili `selectedPageIds` ve aktif sohbet durumu korunur.
   - **Yeni Sohbet (`startNewChat`) vs Sohbeti Temizle (`clearChat`):**
     - *Yeni Sohbet:* `messages = []`, `conversationId = null`, **`selectedPageIds = []`**.
     - *Sohbeti Temizle:* `messages = []`, `conversationId = null`, **`selectedPageIds` korunur** (sunucudan silme yapmaz).
   - **Mesaj Gönderimi (`sendMessage`):**
     1. `text.trim()` boşsa işlem yapılmaz; doluysa kullanıcı mesajı (`role: 'USER'`) anında listeye eklenir ve input kilitlenir.
     2. `POST /api/chat` çağrılır (`pageIds` yalnızca seçili not varsa, `conversationId` yalnızca `null` değilse gönderilir).
     3. Yanıtta `conversationId !== null` ise aktif ID güncellenir. Eğer yeni sohbette `conversationId === null` dönerse fallback olarak `GET /api/chat/conversations` çekilip ilk kaydın `id` değeri atanır.
     4. Yeni bir konuşma oluştuğunda sol paneldeki `['chat', 'conversations']` sorgusu otomatik invalidate edilerek geçmiş listesinde anında görünmesi sağlanır.
     5. Asistan yanıtı (`role: 'ASSISTANT'`) listeye eklenir ve görünüm en alta kaydırılır.
     6. Gönderim hata verirse sohbet akışına `ASSISTANT` rolünde `"Bir hata oluştu: ..."` balonu eklenir; geçmiş yükleme ve silme hataları ise toast ile bildirilir.

### Faz 6 Doğrulama Kriterleri
- Yeni bir sohbet başlatılıp ilk mesaj atıldığında konuşma sol geçmiş paneline otomatik düşer.
- Bağlam olarak seçilen not sayısı üst barda görünür; "Sohbeti Temizle" bağlamı korurken "Yeni Sohbet" bağlamı sıfırlar.
- Aktif olan sohbet geçmişten silindiğinde (`204 No Content`) mesaj ekranı hatasız sıfırlanır.

---

## Faz 7: Profil Sayfası, Uçtan Uca Kontrol ve Teslim

### Amaç
Profil ve şifre güncelleme ekranını tamamlamak, tüm fazlar arası geçişleri ve derleme kalitesini doğrulamak.

### Yapılacaklar
1. **Profil Sayfası (`ProfilePage.tsx` — `/profile`):**
   - `currentUser` üzerinden `İsim`, `Soyisim` ve `Email` bilgilerini gösterir (veri boşsa *"Profil bilgisi bulunamadı"*).
   - Açılır/kapanır **Şifre Değiştir** bölümü:
     - `Yeni Şifre` (zorunlu, `6..100` karakter) ve hatalı yazımı önlemek için istemci taraflı `Yeni Şifre Tekrar` (eşleşme kontrolü).
     - `PUT /api/auth/update` (`{ password }`) çağrısı; başarıda form temizlenir ve bildirim gösterilir.
   - Onay diyaloglu **Çıkış Yap** butonu.
2. **Çapraz Kontrol ve Kalite Güvencesi:**
   - Formlarda kaydedilmemiş veri varken çift tıklama (`submitting` kilidi) kontrolleri.
   - Masaüstü (`>= 1024px`), tablet (`768px`) ve mobil (`375px`) ekran kırılımlarında yerleşim kontrolü.
   - `npm run build` ile üretim paketi doğrulaması.

---

## Faz Özeti ve Önerilen İlerleme Sırası

| Faz | Kapsam | Bağımlılık |
| :---: | :--- | :--- |
| **Faz 1** | Vite + React + TS + Tailwind kurulumu ve tasarım sistemi atomları | — |
| **Faz 2** | Veri tipleri (`eMail`/`surName`), HTTP istemcisi (`text/plain`, `204`, `401/403`) ve API servisleri | Faz 1 |
| **Faz 3** | Auth Context (`/api/auth/me`), Login/Register sayfaları, Route Guard'lar ve `AppLayout` | Faz 2 |
| **Faz 4** | Kişisel Notlar CRUD, Not Detayı (sahip kontrolü + grup bağlama) ve Dosya Ekleri | Faz 3 |
| **Faz 5** | Gruplar (Oluştur, Adla Katıl, Ayrıl, Detay) ve Grup Notu Düzenleme | Faz 4 |
| **Faz 6** | AI Asistan Sohbeti, Bağlam Not Seçici ve Sohbet Geçmişi Paneli | Faz 4 |
| **Faz 7** | Profil & Şifre Güncelleme, Responsive ve Build doğrulaması | Faz 3–6 |
