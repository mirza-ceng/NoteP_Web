import { http } from './httpClient';
import type {
  ChatMessageResponse,
  ChatRequest,
  ChatResponse,
  ConversationSummaryResponse,
} from '@/types/api';

/** Yapay zeka yanıtı ve Render soğuk başlangıcı için geniş zaman aşımı. */
const CHAT_TIMEOUT_MS = 90_000;

/**
 * Sohbet isteği gövdesini kurar: `pageIds` yalnızca doluysa,
 * `conversationId` yalnızca null/undefined değilse eklenir.
 */
export function buildChatRequest(
  message: string,
  pageIds?: number[] | null,
  conversationId?: number | null,
): ChatRequest {
  const body: ChatRequest = { message };
  if (pageIds && pageIds.length > 0) body.pageIds = pageIds;
  if (conversationId !== null && conversationId !== undefined) body.conversationId = conversationId;
  return body;
}

export const chatApi = {
  sendMessage: (message: string, pageIds?: number[] | null, conversationId?: number | null) =>
    http.post<ChatResponse>('/api/chat', buildChatRequest(message, pageIds, conversationId), {
      timeoutMs: CHAT_TIMEOUT_MS,
    }),

  getConversations: (signal?: AbortSignal) =>
    http.get<ConversationSummaryResponse[]>('/api/chat/conversations', { signal }),

  getConversationMessages: (conversationId: number, signal?: AbortSignal) =>
    http.get<ChatMessageResponse[]>(`/api/chat/conversations/${conversationId}`, { signal }),

  /** Backend `204 No Content` döner. */
  deleteConversation: (conversationId: number) =>
    http.delete<void>(`/api/chat/conversations/${conversationId}`),
};
