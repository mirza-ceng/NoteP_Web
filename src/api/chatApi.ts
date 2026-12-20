import { http } from './httpClient';
import type {
  ChatMessageResponse,
  ChatRequest,
  ChatResponse,
  ConversationSummaryResponse,
  LiveSessionRequest,
  LiveSessionResponse,
  LiveToolSearchRequest,
  LiveToolSearchResponse,
  LiveTurnSyncRequest,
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

  // ---------- Gemini 4 Live Sesli Asistan (Faz 6) ----------

  createLiveSession: (req: LiveSessionRequest = {}) => {
    const body: LiveSessionRequest = {};
    if (req.conversationId !== null && req.conversationId !== undefined) {
      body.conversationId = req.conversationId;
    }
    if (req.pageIds && req.pageIds.length > 0) {
      body.pageIds = req.pageIds;
    }
    if (req.voiceName && req.voiceName.trim()) {
      body.voiceName = req.voiceName.trim();
    }
    return http.post<LiveSessionResponse>('/api/chat/live/session', body, {
      timeoutMs: CHAT_TIMEOUT_MS,
    });
  },

  liveSearchNotes: (req: LiveToolSearchRequest) => {
    const body: LiveToolSearchRequest = { query: req.query };
    if (req.excludedPageIds && req.excludedPageIds.length > 0) {
      body.excludedPageIds = req.excludedPageIds;
    }
    return http.post<LiveToolSearchResponse>('/api/chat/live/tool/search-notes', body);
  },

  syncLiveTurn: (conversationId: number, req: LiveTurnSyncRequest) => {
    const body: LiveTurnSyncRequest = {};
    if (req.userTranscript && req.userTranscript.trim()) {
      body.userTranscript = req.userTranscript.trim();
    }
    if (req.assistantTranscript && req.assistantTranscript.trim()) {
      body.assistantTranscript = req.assistantTranscript.trim();
    }
    if (req.interrupted !== undefined) {
      body.interrupted = req.interrupted;
    }
    return http.post<ChatMessageResponse[]>(
      `/api/chat/conversations/${conversationId}/live-turns`,
      body,
    );
  },
};
