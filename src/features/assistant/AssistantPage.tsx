import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Eraser,
  MessagesSquare,
  Mic,
  PanelLeft,
  Plus,
  SendHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { chatApi } from '@/api/chatApi';
import { getErrorMessage } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';
import type { ConversationSummaryResponse } from '@/types/api';
import { ConversationSidebar } from './ConversationSidebar';
import { LiveTranscriptBubbles } from './LiveTranscriptBubbles';
import { LiveVoicePanel } from './LiveVoicePanel';
import { AssistantThinkingBubble, MessageBubble } from './MessageBubble';
import { PageContextModal } from './PageContextModal';
import { chatStore, toUiMessages, useChatStore } from './chatStore';
import { liveVoiceStore, useLiveVoiceStore } from './live/liveVoiceStore';

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function AssistantPage() {
  const { conversationId: rawConvId } = useParams<{ conversationId?: string }>();
  const paramConvId = parsePositiveInt(rawConvId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const session = useChatStore();
  const liveVoice = useLiveVoiceStore();
  const [input, setInput] = useState('');
  const [contextModalOpen, setContextModalOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const loadTokenRef = useRef(0);

  const isLiveActive =
    liveVoice.status === 'connecting' ||
    liveVoice.status === 'listening' ||
    liveVoice.status === 'searching_notes' ||
    liveVoice.status === 'speaking';
  const showLivePanel = isLiveActive || liveVoice.sleeping || liveVoice.status === 'error';
  const controlsLocked = session.isSending || isLiveActive;

  // Sesli oturum yeni bir konuşma oluşturduysa URL'i güncelle.
  useEffect(() => {
    if (
      isLiveActive &&
      liveVoice.conversationId !== null &&
      paramConvId !== liveVoice.conversationId
    ) {
      navigate(`/assistant/${liveVoice.conversationId}`, { replace: true });
    }
  }, [isLiveActive, liveVoice.conversationId, paramConvId, navigate]);

  // Sayfadan çıkıldığında aktif mikrofon / WebSocket bağlantısını kapat.
  useEffect(() => {
    return () => {
      const currentStatus = liveVoiceStore.getSnapshot().status;
      if (currentStatus !== 'idle') {
        void liveVoiceStore.stop();
      }
    };
  }, []);

  const conversationsQuery = useQuery({
    queryKey: queryKeys.chat.conversations,
    queryFn: ({ signal }) => chatApi.getConversations(signal),
  });

  useEffect(() => {
    if (conversationsQuery.isError) {
      toast.error(getErrorMessage(conversationsQuery.error, 'Sohbet geçmişi yüklenemedi.'), {
        id: 'chat-conversations-error',
      });
    }
  }, [conversationsQuery.isError, conversationsQuery.error]);

  const loadConversation = useCallback(
    async (id: number) => {
      const requestToken = ++loadTokenRef.current;
      chatStore.beginLoadConversation(id);
      try {
        const list = await queryClient.fetchQuery({
          queryKey: queryKeys.chat.messages(id),
          queryFn: ({ signal }) => chatApi.getConversationMessages(id, signal),
          staleTime: 0,
        });
        if (loadTokenRef.current !== requestToken) return;
        chatStore.finishLoadConversation(id, toUiMessages(list));
      } catch (error) {
        if (loadTokenRef.current !== requestToken) return;
        chatStore.failLoadConversation(id);
        toast.error(getErrorMessage(error, 'Sohbet mesajları yüklenemedi.'));
      }
    },
    [queryClient],
  );

  // URL'de açıkça bir conversationId varsa ve store'daki aktif ID'den farklıysa geçmişi yükle.
  useEffect(() => {
    if (paramConvId !== null && paramConvId !== chatStore.getState().conversationId) {
      void loadConversation(paramConvId);
    }
  }, [paramConvId, loadConversation]);

  // Mesaj listesi büyüdüğünde veya yükleme/canlı altyazı değiştiğinde en alta kaydır.
  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [session.messages.length, session.isSending, liveVoice.userCaption, liveVoice.assistantCaption]);

  const deleteMutation = useMutation({
    mutationFn: (id: number) => chatApi.deleteConversation(id),
    onSuccess: (_res, deletedId) => {
      queryClient.setQueryData<ConversationSummaryResponse[]>(
        queryKeys.chat.conversations,
        (old) => (old ? old.filter((c) => c.id !== deletedId) : old),
      );
      queryClient.removeQueries({ queryKey: queryKeys.chat.messages(deletedId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.chat.conversations });

      const wasActive = chatStore.handleDeletedConversation(deletedId);
      if (wasActive || paramConvId === deletedId) {
        loadTokenRef.current += 1;
        navigate('/assistant', { replace: true });
      }
      toast.success('Sohbet silindi.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Sohbet silinemedi.'));
    },
  });

  const handleStartLiveVoice = () => {
    if (controlsLocked) return;
    const current = chatStore.getState();
    void liveVoiceStore.start({
      conversationId: current.conversationId,
      pageIds: current.selectedPageIds,
    });
  };

  const handleSelectConversation = (id: number) => {
    if (controlsLocked) return;
    if (id === session.conversationId && session.loadingConversationId === null) {
      if (paramConvId !== id) navigate(`/assistant/${id}`);
      return;
    }
    navigate(`/assistant/${id}`);
    void loadConversation(id);
  };

  const handleStartNewChat = () => {
    if (controlsLocked) return;
    loadTokenRef.current += 1;
    chatStore.startNewChat();
    if (rawConvId !== undefined) {
      navigate('/assistant', { replace: true });
    }
  };

  const handleClearChat = () => {
    if (controlsLocked) return;
    loadTokenRef.current += 1;
    chatStore.clearChat();
    if (rawConvId !== undefined) {
      navigate('/assistant', { replace: true });
    }
  };

  const sendCurrentMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || session.isSending) return;

    const currentState = chatStore.getState();
    const activeConvId = currentState.conversationId;
    const selectedIds = currentState.selectedPageIds;
    const wasNewConversation = activeConvId === null;

    setInput('');
    chatStore.appendOptimisticUserMessage(trimmed);

    try {
      const response = await chatApi.sendMessage(trimmed, selectedIds, activeConvId);
      let resolvedId = response.conversationId;

      // Yeni sohbette conversationId null dönerse geçmiş listesinden ilk kaydın ID'sini ata
      if (wasNewConversation && resolvedId === null) {
        try {
          const latestList = await chatApi.getConversations();
          queryClient.setQueryData(queryKeys.chat.conversations, latestList);
          resolvedId = latestList[0]?.id ?? null;
        } catch {
          // Fallback başarısız olsa bile asistan yanıtı ekranda gösterilir.
        }
      }

      chatStore.resolveAssistantReply(resolvedId, response.response);

      if (wasNewConversation || resolvedId !== activeConvId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.chat.conversations });
      }
      if (resolvedId !== null) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.chat.messages(resolvedId) });
        if (paramConvId !== resolvedId) {
          navigate(`/assistant/${resolvedId}`, { replace: true });
        }
      }
    } catch (error) {
      chatStore.resolveSendError(getErrorMessage(error));
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendCurrentMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendCurrentMessage();
    }
  };

  const selectedCount = session.selectedPageIds.length;
  const isLoadingMessages = session.loadingConversationId !== null;

  return (
    <div className="-mb-24 flex h-[calc(100dvh-7.5rem)] min-h-[26rem] overflow-hidden lg:mb-0 lg:h-dvh">
      <ConversationSidebar
        conversations={conversationsQuery.data ?? []}
        activeConversationId={session.conversationId}
        isLoading={conversationsQuery.isLoading}
        isError={conversationsQuery.isError}
        isDeleting={deleteMutation.isPending}
        disabled={controlsLocked}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectConversation={handleSelectConversation}
        onStartNewChat={handleStartNewChat}
        onDeleteConversation={async (id) => {
          await deleteMutation.mutateAsync(id);
        }}
        onRetry={() => void conversationsQuery.refetch()}
      />

      {/* Sağ ana sohbet çalışma alanı */}
      <section className="flex min-w-0 flex-1 flex-col bg-paper">
        {/* Üst araç çubuğu */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper/95 px-3.5 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sohbet geçmişini aç"
              onClick={() => setMobileSidebarOpen(true)}
              className="size-9 md:hidden"
            >
              <PanelLeft className="size-5" />
            </Button>

            <h1 className="text-lg sm:text-xl">Asistan</h1>

            <Badge tone={selectedCount > 0 ? 'marker' : 'neutral'}>
              {selectedCount > 0 ? `${selectedCount} not (Odak)` : 'Otomatik RAG'}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={controlsLocked}
              leadingIcon={<BookOpen className="size-3.5" />}
              onClick={() => setContextModalOpen(true)}
            >
              Not Seç (Bağlam)
            </Button>

            <Button
              variant="ghost"
              size="sm"
              disabled={
                controlsLocked || (session.messages.length === 0 && session.conversationId === null)
              }
              leadingIcon={<Eraser className="size-3.5" />}
              onClick={handleClearChat}
            >
              Sohbeti Temizle
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={controlsLocked}
              leadingIcon={<Plus className="size-3.5" />}
              onClick={handleStartNewChat}
            >
              Yeni Sohbet
            </Button>
          </div>
        </header>

        {/* Orta mesaj akışı */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-5 sm:px-6">
          <div className="mx-auto flex max-w-3xl flex-col gap-4">
            {isLoadingMessages ? (
              <div aria-busy="true" className="space-y-4 py-4">
                <div className="flex justify-end">
                  <Skeleton className="h-14 w-3/5 rounded-sheet" />
                </div>
                <div className="flex justify-start">
                  <Skeleton className="h-24 w-4/5 rounded-sheet" />
                </div>
              </div>
            ) : session.messages.length === 0 &&
              !session.isSending &&
              !liveVoice.userCaption &&
              !liveVoice.assistantCaption ? (
              <div className="my-6 rounded-sheet bg-sheet shadow-sheet sm:my-12">
                <EmptyState
                  icon={<MessagesSquare />}
                  title="Notlarınızla birlikte düşünün"
                  description={
                    selectedCount > 0
                      ? `Seçili ${selectedCount} not ve eklerine odaklanılıyor. Özet, soru-cevap veya çalışma planı isteyebilirsiniz.`
                      : 'Tüm kişisel ve grup notlarınızda otomatik arama (RAG) aktif. İsterseniz “Not Seç (Bağlam)” ile belirli notlara odaklanabilirsiniz.'
                  }
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      leadingIcon={<BookOpen className="size-4" />}
                      onClick={() => setContextModalOpen(true)}
                    >
                      Not Seç (Bağlam)
                    </Button>
                  }
                />
              </div>
            ) : (
              <>
                {session.messages.map((msg) => (
                  <MessageBubble key={msg.id} message={msg} />
                ))}
                <LiveTranscriptBubbles
                  userCaption={liveVoice.userCaption}
                  assistantCaption={liveVoice.assistantCaption}
                />
                {session.isSending && <AssistantThinkingBubble />}
              </>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {/* Alt mesaj yazma veya canlı ses kontrol alanı */}
        <footer className="border-t border-rule bg-paper px-3.5 py-3 sm:px-6 sm:py-4">
          {showLivePanel ? (
            <LiveVoicePanel
              state={liveVoice}
              onToggleMute={() => void liveVoiceStore.toggleMute()}
              onStop={() => void liveVoiceStore.stop()}
              onRetry={handleStartLiveVoice}
              onDismissError={() => liveVoiceStore.clearError()}
            />
          ) : (
            <form
              onSubmit={handleFormSubmit}
              className="mx-auto flex max-w-3xl items-end gap-2 rounded-sheet bg-sheet p-2 shadow-sheet focus-within:shadow-[0_0_0_2px_var(--color-quink)] sm:gap-2.5"
            >
              <textarea
                name="chat-message"
                rows={2}
                aria-label="Mesajınız"
                placeholder="Sorunuzu yazın… (Göndermek için Enter, alt satır için Shift+Enter)"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={session.isSending || isLoadingMessages}
                className="max-h-40 min-h-[2.75rem] flex-1 resize-y bg-transparent px-2.5 py-2 text-[0.95rem] leading-relaxed text-ink placeholder:text-pencil focus:outline-none focus-visible:shadow-none focus-visible:outline-none disabled:cursor-not-allowed disabled:text-graphite"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={controlsLocked || isLoadingMessages}
                leadingIcon={<Mic className="size-4 text-quink" />}
                onClick={handleStartLiveVoice}
                aria-label="Sesli Konuş"
                title="Sesli Konuş"
              >
                <span className="hidden sm:inline">Sesli</span>
              </Button>
              <Button
                type="submit"
                disabled={!input.trim() || session.isSending || isLoadingMessages}
                leadingIcon={<SendHorizontal className="size-4" />}
              >
                Gönder
              </Button>
            </form>
          )}
        </footer>
      </section>

      <PageContextModal
        open={contextModalOpen}
        selectedIds={session.selectedPageIds}
        onConfirm={(ids) => chatStore.setSelectedPageIds(ids)}
        onClose={() => setContextModalOpen(false)}
      />
    </div>
  );
}
