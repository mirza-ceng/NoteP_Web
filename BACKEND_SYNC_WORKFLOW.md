# NoteP-Web — Backend-to-Frontend Sync Workflow

## Amaç ve Temel Kural
Bu dosya, **NoteP** backend (Spring Boot) tarafında yapılan değişikliklerin **NoteP-Web** (Vite + React + TypeScript + Tailwind v4 + TanStack Query) projesine hatasız aktarılması için zorunlu iş akışını tanımlar.

**KATI KURAL (GATEKEEPER):** Kullanıcı senden yeni bir özellik veya ekran güncellemesi istediğinde **asla doğrudan JSX/TSX veya CSS düzenlemeye geçme**. Aşağıdaki 4 fazı sırayla uygula. Kullanıcı bir fazın girdisini eksik verirse, kod yazmayı durdur ve eksik bilgiyi net sorularla talep et.

**KARAR VE ÖNERİ KURALI:** Kullanıcıya soru sorduğun veya tasarım/mimari karar beklediğin her noktada:
- Açık uçlu bırakmak yerine **2–3 net seçenek** sun.
- Her seçeneğin artı/eksisini tek cümleyle özetle.
- En uygun gördüğün seçeneği **`(Önerilen)`** etiketiyle en üste yaz ve nedenini kısaca belirt (kullanıcı tek kelimeyle onaylayabilsin).

---

## Proje Haritası ve Sabit Kurallar (NoteP-Web)

- **Tipler:** `src/types/api.ts`
- **API & Önbellek Anahtarları:** `src/api/httpClient.ts`, `authApi.ts`, `pagesApi.ts`, `groupsApi.ts`, `chatApi.ts`, `queryKeys.ts`
- **Validasyon & Format:** `src/utils/validators.ts`, `src/utils/formatters.ts`
- **Özellik Modülleri:** `src/features/` (`auth/`, `notes/`, `groups/`, `assistant/`, `profile/`)
- **Tasarım Sistemi & UI Atomları:** `src/index.css`, `src/components/ui/` ve `.agents/skills/frontend-design/SKILL.md`
- **Kırmızı Çizgiler:**
  - Alan adları birebir korunur: `eMail`, `surName`, `groupName`, `groupIds: number[]`.
  - `POST /api/auth/login` düz metin (`text/plain`) döner; `DELETE /api/chat/conversations/{id}` boş gövde (`204 No Content`) döner.
  - `401 Unauthorized` → oturum kapatılır ve `/login`'e yönlendirilir. `403 Forbidden` → oturum açık kalır, backend `error` mesajı toast ile gösterilir.
  - Dosya yüklemede (`FormData`) `Content-Type` başlığı elle set edilmez; istemcide `<= 10 MB` kontrolü korunur.

---

## Faz 1: API Sözleşmesi ve Diff Alımı (Contract Intake)
Kullanıcı "backend güncellendi" dediğinde ilk iş olarak şu iki girdiyi iste:
1. **Backend Sözleşmesi:** `/v3/api-docs` çıktısı, güncel entegrasyon rehberi veya değişen Controller/DTO sınıfları.
2. **Kısa Değişiklik Özeti:**
   - Yeni/değişen endpoint URL'leri ve HTTP metotları
   - Eklenen, silinen veya tipi değişen JSON alanları
   - Yeni doğrulama kuralları, hata kodları veya yetki (JWT/sahiplik) kuralları

**Ajanın Görevi:**
- Gelen sözleşmeyi `src/types/api.ts`, `src/api/` ve `src/utils/validators.ts` ile karşılaştır.
- Etkilenen dosyaların ve kırılacak (`breaking`) alanların net bir listesini çıkarıp kullanıcıya sun.
- Belirsiz kalan bir sözleşme detayı varsa varsayım yapma; seçenekler ve `(Önerilen)` tercih ile sor.

---

## Faz 2: Önce Veri ve Tip Katmanı (Type-Driven Refactor)
UI bileşenlerine dokunmadan önce yalnızca veri katmanını güncelle:
1. `src/types/api.ts` içindeki TypeScript interface/type tanımlarını güncelle.
2. `src/api/` servis fonksiyonlarını ve gerekiyorsa `src/api/queryKeys.ts` + `src/utils/validators.ts` dosyalarını güncelle.
3. Yeni/değişen mutasyonların hangi TanStack Query anahtarlarını invalidate etmesi gerektiğini belirle.
4. Terminalde **`npm run typecheck`** (`tsc -b --noEmit`) çalıştır. *(Not: Proje `tsconfig.json` references kullandığı için `npx tsc --noEmit` yerine `npm run typecheck` kullanılır.)*

**Ajanın Görevi:**
- TypeScript derleyicisinin hata verdiği tüm bileşen ve test dosyalarını listele. Bu liste, UI tarafında güncellenmesi gereken kesin noktalardır.
- Derleyici hatalarını susturmak için **kesinlikle `any` tipi veya `@ts-ignore` kullanma**.

---

## Faz 3: Tasarım ve 4 Durum Planlaması (UI State Mapping)
Bileşen kodlarını değiştirmeden önce kullanıcıya kısa bir tasarım planı sun ve onay al. Yeni eklenen veya değişen her özellik için şu 4 UI durumunu netleştir:
1. **Veri Geldiğinde (Success):** Yeni alanlar/aksiyonlar ekranda nereye yerleşecek? Sahiplik/yetki (`isOwner` vb.) görünürlük kuralı ne olacak?
2. **Boş Döndüğünde (Empty):** Liste boşsa veya yeni alan `null`/boş gelirse ne gösterilecek?
3. **Yüklenirken (Loading):** `Skeleton`, `Spinner` veya çift tıklama (`isPending`) kilidi nasıl olacak?
4. **Hata Aldığında (Error):** Backend'den dönen `400` (`validationErrors`), `401`, `403`, `404`, `500` hataları kullanıcıya nasıl gösterilecek?

**Kural:** Birden fazla makul UX yaklaşımı varsa kullanıcıya seçenekleri **`(Önerilen)`** işaretiyle sun; kullanıcı planı onaylamadan Faz 4'e geçme.

---

## Faz 4: UI Uygulama, Test ve Doğrulama (Implementation)
Kullanıcı onayı alındıktan sonra:
1. Projenin mevcut tasarım sistemine (`src/index.css`, `src/components/ui/` ve `.agents/skills/frontend-design/SKILL.md`) sadık kalarak ilgili `src/features/` bileşenlerini güncelle.
2. Tüm 4 UI durumunu (Success, Empty, Loading, Error) ve çift tıklama kilitlerini eksiksiz uygula.
3. İlgili Vitest birim/entegrasyon testlerini (`src/**/*.test.ts(x)`) yeni sözleşmeye göre güncelle veya yeni senaryo ekle.
4. Sırasıyla şu doğrulama komutlarını çalıştır ve hepsinin sıfır hatayla geçtiğini onayla:
   - `npm run typecheck`
   - `npm test`
   - `npm run build`
5. Kullanıcıya yalnızca değişen dosyaların kısa özetini ve yerelde (`http://localhost:8081`) test etmesi gereken senaryoları ver.

---

## Kesin Yasaklar
- Backend JSON alan isimlerini tahmin etme; sözleşmede yoksa kullanıcıya sor.
- Geçici mock data bırakıp gerçek API bağlantısını atlama.
- Kullanıcının sormadığı ekranlarda veya ilgisiz bileşenlerde keyfi refactor yapma.
- `npm run typecheck`, `npm test` ve `npm run build` doğrulamasını atlama.
