/**
 * NoteP backend veri sözleşmeleri.
 * DİKKAT: `eMail` ve `surName` alan adları backend ile birebir aynıdır (büyük M ve N).
 * Backend `LocalDateTime` alanları saat dilimi olmadan ISO metni olarak gelir.
 */

/** Backend `LocalDateTime` değeri (ör. "2026-12-11T03:15:00.123"). */
export type ApiDateTime = string;

// ---------- İstekler ----------

export interface UserRegisterRequest {
  name: string;
  surName: string;
  eMail: string;
  password: string;
}

export interface UserLoginRequest {
  eMail: string;
  password: string;
}

export interface UserPasswordUpdateRequest {
  password: string;
}

export interface PageRequest {
  title: string;
  content: string;
}

export interface GroupCreateRequest {
  name: string;
  password: string;
}

export interface GroupJoinRequest {
  groupName: string;
  password: string;
}

export interface GroupPasswordUpdateRequest {
  password: string;
}

/** `pageIds` boşsa ve `conversationId` null ise gövdeye eklenmez (bkz. `buildChatRequest`). */
export interface ChatRequest {
  message: string;
  pageIds?: number[];
  conversationId?: number;
}

// ---------- Yanıtlar ----------

export interface UserResponse {
  id: number;
  name: string;
  surName: string;
  eMail: string;
}

export interface AttachmentResponse {
  id: number;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  createdTime: ApiDateTime;
}

export interface PageResponse {
  id: number;
  title: string;
  content: string;
  groupIds: number[];
  ownerId: number;
  ownerName: string;
  attachments?: AttachmentResponse[] | null;
}

export interface GroupResponse {
  id: number;
  name: string;
  ownerId?: number | null;
  ownerName?: string | null;
  members: UserResponse[];
  pages: PageResponse[];
}

export interface ChatResponse {
  conversationId: number | null;
  response: string;
}

export interface ConversationSummaryResponse {
  id: number;
  title: string;
  createdDate: ApiDateTime;
}

export type ChatRole = 'USER' | 'ASSISTANT';

export interface ChatMessageResponse {
  id: number;
  role: ChatRole;
  content: string;
  createdDate: ApiDateTime;
}

export interface ApiMessageResponse {
  message: string;
}

/** Backend `GlobalExceptionHandler` hata gövdesi. */
export interface ApiErrorBody {
  error?: string;
  message?: string;
  status?: number;
  path?: string;
  validationErrors?: Record<string, string>;
}
