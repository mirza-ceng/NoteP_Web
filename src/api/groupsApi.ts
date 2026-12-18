import { http } from './httpClient';
import type {
  ApiMessageResponse,
  GroupCreateRequest,
  GroupInviteRequest,
  GroupInviteResponse,
  GroupJoinRequest,
  GroupPasswordUpdateRequest,
  GroupResponse,
  GroupRoleUpdateRequest,
  JoinByInviteRequest,
  PageRequest,
  PageResponse,
} from '@/types/api';

export const groupsApi = {
  getMyGroups: (signal?: AbortSignal) => http.get<GroupResponse[]>('/api/groups/my-groups', { signal }),

  getGroup: (groupId: number, signal?: AbortSignal) =>
    http.get<GroupResponse>(`/api/groups/${groupId}`, { signal }),

  getGroupPages: (groupId: number, signal?: AbortSignal) =>
    http.get<PageResponse[]>(`/api/groups/${groupId}/pages`, { signal }),

  createGroup: (data: GroupCreateRequest) => http.post<ApiMessageResponse>('/api/groups/create', data),

  /** Katılım grup ID'si ile değil, grup adı (`groupName`) ile yapılır. */
  joinGroup: (data: GroupJoinRequest) => http.post<ApiMessageResponse>('/api/groups/join', data),

  /** Başka üyeler varken OWNER ayrılmaya çalışırsa backend 400 döner. */
  leaveGroup: (groupId: number) => http.delete<ApiMessageResponse>(`/api/groups/${groupId}`),

  updateGroupPage: (groupId: number, pageId: number, data: PageRequest) =>
    http.put<ApiMessageResponse>(`/api/groups/${groupId}/pages/${pageId}`, data),

  /** Yalnızca grup kurucusu (OWNER) çağırabilir. */
  updateGroupPassword: (groupId: number, data: GroupPasswordUpdateRequest) =>
    http.put<ApiMessageResponse>(`/api/groups/${groupId}/password`, data),

  // ---------- Üye & Kurucu Yönetimi ----------

  /** Yalnızca OWNER çağırabilir; ADMIN/MEMBER/VIEWER atanabilir. */
  updateMemberRole: (groupId: number, userId: number, data: GroupRoleUpdateRequest) =>
    http.put<ApiMessageResponse>(`/api/groups/${groupId}/members/${userId}/role`, data),

  /** OWNER herkesi; ADMIN yalnızca MEMBER/VIEWER üyeleri çıkarabilir. */
  kickMember: (groupId: number, userId: number) =>
    http.delete<ApiMessageResponse>(`/api/groups/${groupId}/members/${userId}`),

  /** Kuruculuğu başka bir üyeye devreder; eski kurucu ADMIN olur. */
  transferOwnership: (groupId: number, newOwnerUserId: number) =>
    http.put<ApiMessageResponse>(`/api/groups/${groupId}/transfer-ownership/${newOwnerUserId}`),

  /** Yalnızca OWNER çağırabilir; grubu tamamen siler. */
  deleteGroup: (groupId: number) =>
    http.delete<ApiMessageResponse>(`/api/groups/${groupId}/delete`),

  // ---------- Moderasyon & Not Kopyalama (Fork) ----------

  /** OWNER/ADMIN başkasının notunu gruptan çıkarır; kişisel not ve dosyalar silinmez. */
  removePageFromGroupByModerator: (groupId: number, pageId: number) =>
    http.delete<ApiMessageResponse>(`/api/groups/${groupId}/pages/${pageId}`),

  /** Tüm üyeler (VIEWER dahil) grup notunu ekleriyle birlikte kişisel notlarına kopyalar. */
  copyPageFromGroup: (groupId: number, pageId: number) =>
    http.post<PageResponse>(`/api/groups/${groupId}/pages/${pageId}/copy`),

  // ---------- QR / Süreli Davet Sistemi ----------

  /** OWNER, ADMIN ve MEMBER yeni davet kodu üretebilir. */
  createInvite: (groupId: number, data: GroupInviteRequest = {}) =>
    http.post<GroupInviteResponse>(`/api/groups/${groupId}/invites`, data),

  /** Yalnızca OWNER ve ADMIN aktif davetleri listeleyebilir. */
  getInvites: (groupId: number, signal?: AbortSignal) =>
    http.get<GroupInviteResponse[]>(`/api/groups/${groupId}/invites`, { signal }),

  /** Yalnızca OWNER ve ADMIN aktif daveti iptal edebilir. */
  revokeInvite: (groupId: number, inviteId: number) =>
    http.delete<ApiMessageResponse>(`/api/groups/${groupId}/invites/${inviteId}`),

  /** Giriş yapmış herhangi bir kullanıcı davet koduyla gruba katılır. */
  joinByInvite: (data: JoinByInviteRequest) =>
    http.post<GroupResponse>('/api/groups/join-by-invite', data),
};
