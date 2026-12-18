# NoteP Backend → NoteP-Web Frontend Handoff (Faz 5: Grup RBAC, Moderasyon, Fork & QR Davet)

> **Hedef:** Bu belge, **NoteP-Web** (`Backend-to-Frontend Sync Workflow` Faz 1–4) için **Faz 5** backend güncellemesinin eksiksiz API sözleşmesini, TypeScript tiplerini, doğrulama/hata kurallarını, TanStack Query invalidation haritasını ve rol bazlı UI görünürlük matrisini içerir.
> **Kırmızı Çizgiler (Değişmedi):** `eMail`, `surName`, `groupName`, `groupIds: number[]`, `POST /api/auth/login` (`text/plain`), `DELETE /api/chat/conversations/{id}` (`204 No Content`), `401` (oturum sonu) / `403` (yetki yok, oturum açık kalır) davranışları **aynen korunmuştur**.

---

## 1. Kısa Değişiklik Özeti (Faz 1 — Contract Intake)

Backend'e **4 yeni modül** eklendi (**42/42** birim test `BUILD SUCCESS`):

1. **Grup Rol / Yetki Sistemi (`GroupRole`: `OWNER`, `ADMIN`, `MEMBER`, `VIEWER`):**
   - `GroupResponse.members` artık her üye için `role` ve `joinedAt` alanlarını da döner (**geriye dönük uyumlu** — mevcut `id`, `name`, `surName`, `eMail` alanları aynen durur).
   - `VIEWER` rolündeki üye gruba not paylaşamaz (`PUT /api/pages/{pageId}/add-to-group/{groupId}` → `403`).
2. **Üye & Kurucu Yönetimi:**
   - Rol güncelleme (`OWNER` → `ADMIN`/`MEMBER`/`VIEWER`), üye atma / kick (`OWNER` herkesi; `ADMIN` yalnızca `MEMBER`/`VIEWER`), kuruculuk devri (`transfer-ownership`: eski kurucu `ADMIN` olur), grubu tamamen silme (`OWNER`).
   - **Davranış Değişikliği (`DELETE /api/groups/{id}` — Seçenek A):** `OWNER` rolündeki kullanıcı, grupta başka üyeler varken ayrılmaya çalışırsa **`400 Bad Request`** alır (*"Ayrılmadan önce kuruculuğu başka bir üyeye devretmelisiniz."*). Gruptaki tek üye kendisiyse ayrılma işlemi grubu otomatik siler.
3. **Grup İçi Moderasyon & Not Kopyalama (Fork — K6 Korunarak):**
   - **Moderasyon (`OWNER`/`ADMIN`):** Başkasının notunu gruptan çıkarabilir (`DELETE /api/groups/{id}/pages/{pageId}`). Kişisel not ve S3 dosyaları **asla silinmez**.
   - **Fork / Kopyala (Tüm üyeler, `VIEWER` dahil):** Gruptaki bir notu başlık, içerik ve ek dosyalarıyla (referans sayımlı S3 paylaşımı) kendi kişisel notlarına kopyalayabilir (`POST /api/groups/{id}/pages/{pageId}/copy`). Yeni not otomatik RAG'a indekslenir.
4. **QR / Süreli Davet Sistemi (`GroupInvite`):**
   - `OWNER`, `ADMIN` ve `MEMBER` süreli ve opsiyonel kullanım limitli rastgele davet `token`'ı üretebilir (`defaultRole` yalnızca `MEMBER` veya `VIEWER`; `VIEWER` davet üretemez).
   - `OWNER` ve `ADMIN` aktif davetleri listeleyebilir ve anında iptal edebilir.
   - Herhangi bir giriş yapmış kullanıcı `POST /api/groups/join-by-invite` ile token gönderip gruba katılabilir.

### Etkilenen Frontend Dosyaları (Tahmini)
- `src/types/api.ts` (yeni tipler + `GroupResponse.members` genişletmesi)
- `src/api/groupsApi.ts` ve `src/api/queryKeys.ts`
- `src/utils/validators.ts` (davet oluşturma ve token girişi validasyonları)
- `src/features/groups/` (üye listesi rol rozetleri & aksiyonları, moderasyon butonu, fork butonu, QR davet modalı, davetle katılma ekranı/modalı, kurucu ayrılma yönlendirmesi)
- `src/features/notes/` (`VIEWER` olunan grupların "Gruba Paylaş" listesinde devre dışı bırakılması)

---

## 2. Kesin TypeScript Tipleri (`src/types/api.ts`)

```typescript
// ===================== GROUP ROLES & MEMBERS =====================
export type GroupRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
export type AssignableGroupRole = "ADMIN" | "MEMBER" | "VIEWER";
export type InviteDefaultRole = "MEMBER" | "VIEWER";

export interface GroupMemberResponse {
  id: number;
  name: string;
  surName: string;
  eMail: string;
  role: GroupRole;
  joinedAt: string | null; // ISO-8601 (mevcut legacy satırlarda null olabilir)
}

// GÜNCELLENDİ: members tipi UserResponse[] -> GroupMemberResponse[]
export interface GroupResponse {
  id: number;
  name: string;
  ownerId: number | null;
  ownerName: string | null;
  members: GroupMemberResponse[];
  pages: PageResponse[];
}

export interface GroupRoleUpdateRequest {
  role: AssignableGroupRole; // Zorunlu (@NotNull) — "OWNER" gönderilemez (400)
}

// ===================== QR / TIMED INVITES =====================
export interface GroupInviteRequest {
  defaultRole?: InviteDefaultRole; // Opsiyonel; varsayılan "MEMBER" ("OWNER"/"ADMIN" -> 400)
  expiresInMinutes?: number;       // Opsiyonel; 1..43200, varsayılan 1440 (24 saat)
  maxUses?: number | null;         // Opsiyonel; null/undefined => sınırsız, min 1
}

export interface GroupInviteResponse {
  id: number;
  token: string;                   // 32 karakter URL-safe rastgele token (QR kodun içeriği)
  groupId: number;
  groupName: string;
  createdById: number;
  createdByName: string;
  defaultRole: InviteDefaultRole;
  expiresAt: string;               // ISO-8601
  maxUses: number | null;
  usedCount: number;
  revoked: boolean;
  createdAt: string | null;
}

export interface JoinByInviteRequest {
  token: string;                   // Zorunlu (@NotBlank)
}
```

---

## 3. Yeni ve Değişen Endpoint Sözleşmesi (`src/api/groupsApi.ts`)

Tüm uç noktalar `Authorization: Bearer <token>` gerektirir.

### 3.1 Üye & Kurucu Yönetimi

| Method | Endpoint | Yetki | İstek Gövdesi | Başarılı Yanıt (`200 OK`) | Olası Hatalar |
| --- | --- | --- | --- | --- | --- |
| `PUT` | `/api/groups/{id}/members/{userId}/role` | `OWNER` | `{ "role": "ADMIN" \| "MEMBER" \| "VIEWER" }` | `{ "message": "Üye rolü başarıyla güncellendi." }` | `400` (`OWNER` atanmaya veya kendi rolünü değiştirmeye çalışılırsa), `403`, `404` |
| `DELETE` | `/api/groups/{id}/members/{userId}` | `OWNER`, `ADMIN` | Yok | `{ "message": "Üye gruptan çıkarıldı." }` | `400` (kendini atma), `403` (`OWNER`'ı atma veya `ADMIN`'in başka `ADMIN`'i atması), `404` |
| `PUT` | `/api/groups/{id}/transfer-ownership/{newOwnerUserId}` | `OWNER` | Yok | `{ "message": "Grup kuruculuğu başarıyla devredildi." }` | `400` (kendine devir), `403`, `404` (hedef üye değilse) |
| `DELETE` | `/api/groups/{id}` *(güncellendi)* | Grup Üyesi | Yok | `{ "message": "Ayrılma işlemi başarılı." }` | `400` (`"Ayrılmadan önce kuruculuğu başka bir üyeye devretmelisiniz."` — başka üye varken `OWNER` çıkamaz), `403`, `404` |
| `DELETE` | `/api/groups/{id}/delete` | `OWNER` | Yok | `{ "message": "Grup başarıyla silindi." }` | `403`, `404` |

### 3.2 Moderasyon & Not Kopyalama (Fork)

| Method | Endpoint | Yetki | İstek Gövdesi | Başarılı Yanıt (`200 OK`) | Olası Hatalar |
| --- | --- | --- | --- | --- | --- |
| `DELETE` | `/api/groups/{id}/pages/{pageId}` | `OWNER`, `ADMIN` | Yok | `{ "message": "Not gruptan çıkarıldı." }` | `403`, `404` (not bu grupta yoksa) |
| `POST` | `/api/groups/{id}/pages/{pageId}/copy` | Tüm üyeler (`VIEWER` dahil) | Yok | **`PageResponse`** (yeni oluşturulan kişisel not, `groupIds: []`, ek dosyalar dahil) | `403`, `404` (not bu grupta yoksa) |

### 3.3 QR / Süreli Davet Sistemi

| Method | Endpoint | Yetki | İstek Gövdesi | Başarılı Yanıt (`200 OK`) | Olası Hatalar |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/groups/{id}/invites` | `OWNER`, `ADMIN`, `MEMBER` | `GroupInviteRequest` *(opsiyonel, `{}` gönderilebilir)* | **`GroupInviteResponse`** | `400` (`defaultRole` `OWNER`/`ADMIN` ise veya `expiresInMinutes`/`maxUses` sınır dışı), `403` (`VIEWER`), `404` |
| `GET` | `/api/groups/{id}/invites` | `OWNER`, `ADMIN` | Yok | **`GroupInviteResponse[]`** *(yalnızca aktif, iptal edilmemiş, süresi & limiti dolmamış)* | `403` (`MEMBER`/`VIEWER`) |
| `DELETE` | `/api/groups/{id}/invites/{inviteId}` | `OWNER`, `ADMIN` | Yok | `{ "message": "Davet iptal edildi." }` | `403`, `404` |
| `POST` | `/api/groups/join-by-invite` | Tüm giriş yapmış kullanıcılar | `{ "token": "..." }` | **`GroupResponse`** (katıldığı grubun detayı) | `404` (`"Geçersiz davet kodu!"`), `400` (`"Bu davet kodu iptal edilmiş!"`, `"Bu davet kodunun süresi dolmuş!"`, `"Bu davet kodunun kullanım limiti dolmuş!"`, `"KULLANICI ZATEN GRUBA UYE!"`) |

### 3.4 Mevcut Uçta Yetki Güncellemesi (`pagesApi.ts`)
- `PUT /api/pages/{pageId}/add-to-group/{groupId}`: Artık `VIEWER` rolündeki üyeler gruba not ekleyemez → **`403 Forbidden`**.

---

## 4. TanStack Query Invalidation Haritası (`src/api/queryKeys.ts`)

Önerilen yeni query key: `groupInvites: (groupId: number) => ["groups", groupId, "invites"] as const`.

| Mutasyon | Invalidate Edilecek Query Key'ler |
| --- | --- |
| `updateMemberRole(groupId, userId, req)` | `groups`, `groupDetail(groupId)` |
| `kickMember(groupId, userId)` | `groups`, `groupDetail(groupId)` |
| `transferOwnership(groupId, newOwnerUserId)` | `groups`, `groupDetail(groupId)` |
| `deleteGroup(groupId)` | `groups`, `pages` *(silinen grubun `groupIds`'ten düşmesi için)*; ardından grup listesine yönlendir |
| `leaveFromGroup(groupId)` | `groups`, `pages`; ardından grup listesine yönlendir |
| `removePageFromGroupByModerator(groupId, pageId)` | `groupDetail(groupId)`, `groupPages(groupId)`, `pages` |
| `copyPageFromGroup(groupId, pageId)` | `pages` *(yeni kopyalanan not `my-list`'te anında görünsün)* |
| `createInvite(groupId, req)` | `groupInvites(groupId)` |
| `revokeInvite(groupId, inviteId)` | `groupInvites(groupId)` |
| `joinByInvite(req)` | `groups` *(dönen `GroupResponse.id` ile doğrudan grup detayına yönlendirilebilir)* |

---

## 5. Rol Bazlı UI Görünürlük Matrisi (Faz 3 İçin)

Grup detay ekranında mevcut kullanıcının rolü şu şekilde türetilir:
```typescript
const myRole: GroupRole | undefined = group.members.find(m => m.id === currentUser.id)?.role;
```

| UI Aksiyonu | Görünürlük Koşulu |
| --- | --- |
| Notu gruba paylaş (`add-to-group`) | `myRole === "OWNER" \|\| myRole === "ADMIN" \|\| myRole === "MEMBER"` (`VIEWER` grupları seçicide pasif/gizli) |
| Kendi notunu düzenle / sil / gruptan çıkar | `page.ownerId === currentUser.id` (**K6:** başkasının notu için asla gösterilmez) |
| **Başkasının notunu gruptan çıkar (Moderasyon)** | `(myRole === "OWNER" \|\| myRole === "ADMIN") && page.ownerId !== currentUser.id` |
| **Kendi Notlarıma Kopyala (Fork)** | Tüm grup üyeleri (`VIEWER` dahil) — kendi notunda opsiyonel olarak gizlenebilir |
| **QR / Davet Kodu Üret** | `myRole === "OWNER" \|\| myRole === "ADMIN" \|\| myRole === "MEMBER"` (`VIEWER` görmez) |
| **Aktif Davetleri Listele & İptal Et** | `myRole === "OWNER" \|\| myRole === "ADMIN"` |
| **Üye At (Kick)** | `member.id !== currentUser.id` ve (`myRole === "OWNER"` ise `member.role !== "OWNER"`; `myRole === "ADMIN"` ise `member.role === "MEMBER" \|\| member.role === "VIEWER"`) |
| **Üye Rolü Değiştir (`ADMIN`/`MEMBER`/`VIEWER`)** | `myRole === "OWNER" && member.id !== currentUser.id` |
| **Kuruculuğu Devret (`transfer-ownership`)** | `myRole === "OWNER" && member.id !== currentUser.id` |
| **Grup Şifresini Güncelle / Grubu Sil** | `myRole === "OWNER"` |
| **Gruptan Ayrıl (`leave`)** | Tüm üyeler; ancak `myRole === "OWNER" && group.members.length > 1` ise kullanıcıya önce *"Kuruculuğu Devret"* veya *"Grubu Sil"* yönlendirmesi gösterilir |

---

## 6. Faz 3 & Faz 4 İçin Kritik UX ve 4-Durum Notları

1. **QR Kod Üretimi & Okuma:**
   - Backend yalnızca güvenli `token` string'ini döner; QR görseli frontend tarafında (örn. `qrcode.react` veya hafif bir QR kütüphanesiyle) `invite.token` (veya deep-link `https://.../join?token=<token>`) üzerinden üretilir; yanında **"Kodu Kopyala"** butonu bulunmalıdır.
   - *"Davet Kodu ile Katıl"* modal/formunda kullanıcı token'ı yapıştırır (veya QR linkinden otomatik doldurulur) → `POST /api/groups/join-by-invite` → dönen `GroupResponse.id` ile doğrudan gruba yönlendirilir.
2. **Moderasyon Onay Metni:**
   - `DELETE /api/groups/{id}/pages/{pageId}` öncesi onay modalında açıkça belirt: *"Bu işlem notu yalnızca bu gruptan çıkarır; not sahibinin kişisel notu ve dosyaları silinmez."*
3. **Fork (Kopyala) Geri Bildirimi:**
   - `POST /api/groups/{id}/pages/{pageId}/copy` butonunda `isPending` kilidi olmalı; başarıda `pages` invalidate edilip *"Not ekleriyle birlikte 'Notlarım' bölümüne kopyalandı."* toast'ı gösterilmelidir.
4. **Hata & Yüklenme Durumları:**
   - Tüm yeni mutasyonlarda çift tıklama (`isPending`) kilidi; aktif davet listesinde `Skeleton` ve boş durumda *"Aktif davet bulunmuyor"* empty-state gösterilmelidir.
   - `400` (`validationErrors` veya `error`), `403` (oturumu kapatmadan toast), `404` hataları mevcut `httpClient` akışıyla tutarlı işlenmelidir.
