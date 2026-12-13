import { http } from './httpClient';
import type {
  ApiMessageResponse,
  GroupCreateRequest,
  GroupJoinRequest,
  GroupPasswordUpdateRequest,
  GroupResponse,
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

  leaveGroup: (groupId: number) => http.delete<ApiMessageResponse>(`/api/groups/${groupId}`),

  updateGroupPage: (groupId: number, pageId: number, data: PageRequest) =>
    http.put<ApiMessageResponse>(`/api/groups/${groupId}/pages/${pageId}`, data),

  /** Yalnızca grup yöneticisi (owner) çağırabilir. */
  updateGroupPassword: (groupId: number, data: GroupPasswordUpdateRequest) =>
    http.put<ApiMessageResponse>(`/api/groups/${groupId}/password`, data),
};
