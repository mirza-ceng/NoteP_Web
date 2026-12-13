import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { Button, ConfirmDialog, Skeleton } from '@/components/ui';
import type { ConversationSummaryResponse } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatConversationDate } from '@/utils/formatters';

type ConversationSidebarProps = {
  conversations: ConversationSummaryResponse[];
  activeConversationId: number | null;
  isLoading: boolean;
  isError: boolean;
  isDeleting: boolean;
  disabled?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectConversation: (conversationId: number) => void;
  onStartNewChat: () => void;
  onDeleteConversation: (conversationId: number) => Promise<void>;
  onRetry: () => void;
};

export function ConversationSidebar({
  conversations,
  activeConversationId,
  isLoading,
  isError,
  isDeleting,
  disabled,
  mobileOpen,
  onCloseMobile,
  onSelectConversation,
  onStartNewChat,
  onDeleteConversation,
  onRetry,
}: ConversationSidebarProps) {
  const [deleteTarget, setDeleteTarget] = useState<ConversationSummaryResponse | null>(null);
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (mobileOpen && !dialog.open) dialog.showModal();
    if (!mobileOpen && dialog.open) dialog.close();
  }, [mobileOpen]);

  const panelContent = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-rule px-4">
        <h2 className="text-base font-semibold text-ink">Geçmiş Sohbetler</h2>
        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            leadingIcon={<Plus className="size-4" />}
            aria-label="Geçmiş panelinden yeni sohbet başlat"
            onClick={() => {
              onStartNewChat();
              if (isMobileDrawer) onCloseMobile();
            }}
          >
            Yeni
          </Button>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Geçmiş panelini kapat"
              className="grid size-9 place-items-center rounded-control text-graphite hover:bg-sheet-sunk hover:text-ink"
            >
              <X className="size-5" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {isLoading ? (
          <div aria-busy="true" className="space-y-2 p-1">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : isError ? (
          <div className="rounded-control bg-sheet p-4 text-center shadow-sheet">
            <p className="text-sm text-graphite">Sohbet geçmişi alınamadı.</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              leadingIcon={<RotateCcw className="size-3.5" />}
              onClick={onRetry}
            >
              Tekrar Dene
            </Button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex flex-col items-center px-3 py-10 text-center text-graphite">
            <MessageSquare className="mb-2.5 size-5 text-pencil" />
            <p className="text-sm">Henüz kayıtlı bir sohbet yok.</p>
          </div>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const dateText = formatConversationDate(conv.createdDate);
              return (
                <li key={conv.id} className="group relative flex items-center">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      onSelectConversation(conv.id);
                      if (isMobileDrawer) onCloseMobile();
                    }}
                    className={cn(
                      'flex w-full min-w-0 flex-col items-start rounded-control px-3 py-2.5 pr-10 text-left transition-colors disabled:opacity-60',
                      isActive
                        ? 'bg-sheet text-ink shadow-sheet'
                        : 'text-graphite hover:bg-sheet-sunk hover:text-ink',
                    )}
                  >
                    <span
                      className={cn(
                        'w-full truncate text-[0.9rem]',
                        isActive ? 'font-semibold text-ink' : 'font-medium text-ink/90',
                      )}
                      title={conv.title}
                    >
                      {conv.title || `Sohbet #${conv.id}`}
                    </span>
                    {dateText && (
                      <span className="mt-0.5 text-[0.75rem] text-pencil tabular-nums">
                        {dateText}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={disabled || isDeleting}
                    aria-label={`“${conv.title || `Sohbet #${conv.id}`}” sohbetini sil`}
                    title="Sohbeti sil"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(conv);
                    }}
                    className={cn(
                      'absolute right-1.5 grid size-7 place-items-center rounded-control text-pencil transition-colors hover:bg-danger-wash hover:text-danger disabled:opacity-40',
                      !isActive && 'md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100',
                    )}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Masaüstü / tablet sabit sol bölme */}
      <aside
        aria-label="Sohbet geçmişi"
        className="hidden shrink-0 flex-col border-r border-rule bg-paper md:flex md:w-60 lg:w-72"
      >
        {panelContent(false)}
      </aside>

      {/* Mobil çekmece (drawer) */}
      <dialog
        ref={drawerRef}
        aria-label="Sohbet geçmişi çekmecesi"
        onCancel={(e) => {
          e.preventDefault();
          onCloseMobile();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onCloseMobile();
        }}
        className="m-0 h-dvh max-h-none w-[min(20rem,88vw)] max-w-none bg-paper p-0 text-ink shadow-lift backdrop:bg-ink/40 backdrop:backdrop-blur-[2px] md:hidden"
      >
        {mobileOpen && panelContent(true)}
      </dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Sohbet silinsin mi?"
        description={
          deleteTarget
            ? `“${deleteTarget.title || `Sohbet #${deleteTarget.id}`}” konuşması geçmişten kalıcı olarak silinecek.`
            : undefined
        }
        confirmLabel="Sohbeti sil"
        loading={isDeleting}
        onConfirm={() => {
          if (deleteTarget && !isDeleting) {
            void onDeleteConversation(deleteTarget.id).finally(() => {
              setDeleteTarget(null);
            });
          }
        }}
        onCancel={() => {
          if (!isDeleting) setDeleteTarget(null);
        }}
      />
    </>
  );
}
