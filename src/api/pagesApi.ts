import { isApiError, http } from './httpClient';
import type { ApiMessageResponse, AttachmentResponse, PageRequest, PageResponse } from '@/types/api';

/** Ek yükleme isteği uzun sürebilir (bulut depolama). */
const UPLOAD_TIMEOUT_MS = 120_000;

export const pagesApi = {
  getMyPages: (signal?: AbortSignal) => http.get<PageResponse[]>('/api/pages/my-list', { signal }),

  createPage: (data: PageRequest) => http.post<ApiMessageResponse>('/api/pages/save', data),

  updatePage: (pageId: number, data: PageRequest) =>
    http.put<ApiMessageResponse>(`/api/pages/${pageId}`, data),

  deletePage: (pageId: number) => http.delete<ApiMessageResponse>(`/api/pages/${pageId}`),

  addPageToGroup: (pageId: number, groupId: number) =>
    http.put<ApiMessageResponse>(`/api/pages/${pageId}/add-to-group/${groupId}`),

  /** `groupId` verilirse yalnızca o gruptan, verilmezse tüm gruplardan çıkarır. */
  removePageFromGroup: (pageId: number, groupId?: number) =>
    http.put<ApiMessageResponse>(
      groupId !== undefined
        ? `/api/pages/${pageId}/remove-from-group/${groupId}`
        : `/api/pages/${pageId}/remove-from-group`,
    ),

  /**
   * Hibrit ek listesi: sunucu listeyi verirse dizi döner.
   * 404/405 (endpoint henüz yok) durumunda hata göstermeden `null` döner;
   * çağıran taraf oturum içi yerel listeye düşer.
   */
  getAttachments: async (pageId: number, signal?: AbortSignal): Promise<AttachmentResponse[] | null> => {
    try {
      const list = await http.get<AttachmentResponse[] | undefined>(`/api/pages/${pageId}/attachments`, {
        signal,
      });
      return Array.isArray(list) ? list : [];
    } catch (error) {
      if (isApiError(error) && (error.status === 404 || error.status === 405)) return null;
      throw error;
    }
  },

  uploadAttachment: (pageId: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return http.post<AttachmentResponse>(`/api/pages/${pageId}/attachments`, form, {
      timeoutMs: UPLOAD_TIMEOUT_MS,
    });
  },

  deleteAttachment: (pageId: number, attachmentId: number) =>
    http.delete<ApiMessageResponse>(`/api/pages/${pageId}/attachments/${attachmentId}`),
};
