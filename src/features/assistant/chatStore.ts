import { useSyncExternalStore } from 'react';
import type { ChatMessageResponse, ChatRole } from '@/types/api';

export interface UiChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdDate: string;
  isError?: boolean;
}

export interface ChatSessionState {
  conversationId: number | null;
  messages: UiChatMessage[];
  selectedPageIds: number[];
  isSending: boolean;
  loadingConversationId: number | null;
}

const INITIAL_STATE: ChatSessionState = {
  conversationId: null,
  messages: [],
  selectedPageIds: [],
  isSending: false,
  loadingConversationId: null,
};

let state: ChatSessionState = INITIAL_STATE;
let localSeq = 1;
const listeners = new Set<() => void>();

function setState(updater: (prev: ChatSessionState) => ChatSessionState) {
  state = updater(state);
  for (const listener of listeners) listener();
}

export function toUiMessages(items: ChatMessageResponse[]): UiChatMessage[] {
  return items.map((m) => ({
    id: `srv-${m.id}`,
    role: m.role,
    content: m.content,
    createdDate: m.createdDate,
  }));
}

export function createLocalMessage(
  role: ChatRole,
  content: string,
  options: { isError?: boolean } = {},
): UiChatMessage {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const localIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  localSeq += 1;
  return {
    id: `loc-${Date.now()}-${localSeq}`,
    role,
    content,
    createdDate: localIso,
    isError: options.isError,
  };
}

export const chatStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getState(): ChatSessionState {
    return state;
  },

  /** Yeni Sohbet: mesajlar, aktif konuşma ID'si VE seçili bağlam notları sıfırlanır. */
  startNewChat() {
    setState((prev) => ({
      ...prev,
      conversationId: null,
      messages: [],
      selectedPageIds: [],
      loadingConversationId: null,
    }));
  },

  /** Sohbeti Temizle: mesajlar ve konuşma ID'si sıfırlanır, seçili bağlam notları KORUNUR. */
  clearChat() {
    setState((prev) => ({
      ...prev,
      conversationId: null,
      messages: [],
      loadingConversationId: null,
    }));
  },

  setSelectedPageIds(pageIds: number[]) {
    const unique = Array.from(new Set(pageIds));
    setState((prev) => ({
      ...prev,
      selectedPageIds: unique,
    }));
  },

  removeSelectedPage(pageId: number) {
    if (!state.selectedPageIds.includes(pageId)) return;
    setState((prev) => ({
      ...prev,
      selectedPageIds: prev.selectedPageIds.filter((id) => id !== pageId),
    }));
  },

  beginLoadConversation(conversationId: number) {
    setState((prev) => ({
      ...prev,
      conversationId,
      messages: [],
      loadingConversationId: conversationId,
    }));
  },

  finishLoadConversation(conversationId: number, messages: UiChatMessage[]) {
    setState((prev) => {
      if (prev.conversationId !== conversationId) return prev;
      return {
        ...prev,
        messages,
        loadingConversationId: null,
      };
    });
  },

  failLoadConversation(conversationId: number) {
    setState((prev) => {
      if (prev.conversationId !== conversationId) return prev;
      return {
        ...prev,
        loadingConversationId: null,
      };
    });
  },

  appendOptimisticUserMessage(content: string) {
    const userMsg = createLocalMessage('USER', content);
    setState((prev) => ({
      ...prev,
      messages: [...prev.messages, userMsg],
      isSending: true,
    }));
  },

  resolveAssistantReply(nextConversationId: number | null, replyText: string) {
    const assistantMsg = createLocalMessage('ASSISTANT', replyText);
    setState((prev) => ({
      ...prev,
      conversationId: nextConversationId ?? prev.conversationId,
      messages: [...prev.messages, assistantMsg],
      isSending: false,
    }));
  },

  resolveSendError(errorMessage: string) {
    const errMsg = createLocalMessage('ASSISTANT', `Bir hata oluştu: ${errorMessage}`, {
      isError: true,
    });
    setState((prev) => ({
      ...prev,
      messages: [...prev.messages, errMsg],
      isSending: false,
    }));
  },

  /** Sesli oturum yeni bir konuşma oluşturduğunda aktif conversationId'yi günceller. */
  setActiveConversationId(conversationId: number) {
    setState((prev) => {
      if (prev.conversationId === conversationId) return prev;
      return {
        ...prev,
        conversationId,
      };
    });
  },

  /** `live-turns` ucundan dönen kaydedilmiş mesajları yinelenmeden zaman çizelgesine ekler. */
  appendServerMessages(conversationId: number, items: ChatMessageResponse[]) {
    if (items.length === 0) return;
    const mapped = toUiMessages(items);
    setState((prev) => {
      const targetConvId = prev.conversationId ?? conversationId;
      if (targetConvId !== conversationId) return prev;
      const existingIds = new Set(prev.messages.map((m) => m.id));
      const fresh = mapped.filter((m) => !existingIds.has(m.id));
      if (fresh.length === 0 && prev.conversationId === conversationId) return prev;
      return {
        ...prev,
        conversationId,
        messages: fresh.length > 0 ? [...prev.messages, ...fresh] : prev.messages,
      };
    });
  },

  /** Geçmişten silinen konuşma aktif konuşmaysa ekranı sıfırlar (seçili bağlam korunur). */
  handleDeletedConversation(deletedId: number): boolean {
    if (state.conversationId !== deletedId) return false;
    setState((prev) => ({
      ...prev,
      conversationId: null,
      messages: [],
      loadingConversationId: null,
    }));
    return true;
  },

  /** Oturum kapatıldığında tüm sohbet belleğini temizler. */
  resetAll() {
    if (state === INITIAL_STATE) return;
    state = INITIAL_STATE;
    for (const listener of listeners) listener();
  },
};

export function useChatStore(): ChatSessionState {
  return useSyncExternalStore(chatStore.subscribe, chatStore.getState);
}
