import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, NotebookPen, Users } from 'lucide-react';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage } from '@/api/httpClient';
import { pagesApi } from '@/api/pagesApi';
import { queryKeys } from '@/api/queryKeys';
import { Badge, Button, EmptyState, ErrorState, Modal, Skeleton } from '@/components/ui';
import type { PageResponse } from '@/types/api';
import { cn } from '@/utils/cn';

type PageContextModalProps = {
  open: boolean;
  selectedIds: number[];
  onConfirm: (nextIds: number[]) => void;
  onClose: () => void;
};

type ContextPageItem = {
  page: PageResponse;
  groupNames: string[];
};

export function PageContextModal({
  open,
  selectedIds,
  onConfirm,
  onClose,
}: PageContextModalProps) {
  const navigate = useNavigate();
  const [draftIds, setDraftIds] = useState<number[]>(selectedIds);

  const pagesQuery = useQuery({
    queryKey: queryKeys.pages.myList,
    queryFn: ({ signal }) => pagesApi.getMyPages(signal),
    enabled: open,
    staleTime: 0,
  });

  const groupsQuery = useQuery({
    queryKey: queryKeys.groups.myGroups,
    queryFn: ({ signal }) => groupsApi.getMyGroups(signal),
    enabled: open,
    staleTime: 0,
  });

  // Modal her açıldığında mevcut seçimi taslağa kopyala; "İptal" bu seçimi değiştirmez.
  useEffect(() => {
    if (open) {
      setDraftIds(selectedIds);
    }
  }, [open, selectedIds]);

  const contextItems = useMemo<ContextPageItem[]>(() => {
    const byId = new Map<number, ContextPageItem>();

    for (const p of pagesQuery.data ?? []) {
      byId.set(p.id, { page: p, groupNames: [] });
    }

    for (const g of groupsQuery.data ?? []) {
      for (const p of g.pages ?? []) {
        const existing = byId.get(p.id);
        if (existing) {
          if (!existing.groupNames.includes(g.name)) {
            existing.groupNames.push(g.name);
          }
        } else {
          byId.set(p.id, { page: p, groupNames: [g.name] });
        }
      }
    }

    return Array.from(byId.values());
  }, [pagesQuery.data, groupsQuery.data]);

  const isLoading = pagesQuery.isLoading && contextItems.length === 0;
  const isError = pagesQuery.isError && groupsQuery.isError;
  const bothSettled =
    (pagesQuery.isSuccess || pagesQuery.isError) && (groupsQuery.isSuccess || groupsQuery.isError);

  // Silinmiş not ID'leri varsa liste yüklendiğinde taslaktan ayıkla
  useEffect(() => {
    if (!open || !bothSettled) return;
    const validSet = new Set(contextItems.map((item) => item.page.id));
    setDraftIds((prev) => {
      const cleaned = prev.filter((id) => validSet.has(id));
      return cleaned.length === prev.length ? prev : cleaned;
    });
  }, [open, bothSettled, contextItems]);

  const togglePage = (id: number) => {
    setDraftIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const confirmLabel =
    draftIds.length === 0 ? 'Otomatik RAG (Bağlam Yok)' : `${draftIds.length} Not Seçildi`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bağlam Notlarını Seç"
      description="Seçtiğiniz kişisel veya grup notlarına odaklanılır. Seçim yapmazsanız tüm notlarınızda otomatik RAG araması çalışır."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            İptal
          </Button>
          <Button
            onClick={() => {
              onConfirm(draftIds);
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {isLoading ? (
        <div aria-busy="true" className="space-y-2.5 py-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : isError ? (
        <ErrorState
          title="Notlar yüklenemedi"
          description={getErrorMessage(pagesQuery.error ?? groupsQuery.error)}
          onRetry={() => {
            void pagesQuery.refetch();
            void groupsQuery.refetch();
          }}
          retrying={pagesQuery.isFetching || groupsQuery.isFetching}
          className="py-6"
        />
      ) : contextItems.length === 0 ? (
        <EmptyState
          icon={<NotebookPen />}
          title="Henüz notunuz yok"
          description="Bağlam olarak seçebilmek için önce bir kişisel not oluşturun veya bir çalışma grubuna katılın."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                navigate('/notes/new');
              }}
            >
              Not Oluştur
            </Button>
          }
          className="py-8"
        />
      ) : (
        <div className="py-1">
          <div className="mb-3 flex items-center justify-between text-sm text-graphite">
            <span>{contextItems.length} not listeleniyor</span>
            {draftIds.length > 0 ? (
              <button
                type="button"
                onClick={() => setDraftIds([])}
                className="font-medium text-quink hover:underline"
              >
                Seçimi kaldır
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDraftIds(contextItems.map((item) => item.page.id))}
                className="font-medium text-quink hover:underline"
              >
                Tümünü seç
              </button>
            )}
          </div>

          <ul className="space-y-2">
            {contextItems.map(({ page, groupNames }) => {
              const checked = draftIds.includes(page.id);
              const isInGroup = groupNames.length > 0 || (page.groupIds?.length ?? 0) > 0;
              const groupLabel =
                groupNames.length > 0 ? groupNames.join(', ') : 'Grupta';
              return (
                <li key={page.id}>
                  <label
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-control px-3.5 py-3 transition-colors',
                      checked
                        ? 'bg-quink-wash shadow-[inset_0_0_0_2px_var(--color-quink)]'
                        : 'bg-sheet shadow-[inset_0_0_0_1px_var(--color-rule)] hover:bg-sheet-sunk/50',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePage(page.id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden
                      className={cn(
                        'mt-0.5 grid size-5 shrink-0 place-items-center rounded-[0.3rem] transition-colors',
                        checked
                          ? 'bg-quink text-white'
                          : 'bg-sheet shadow-[inset_0_0_0_1.5px_var(--color-rule-strong)]',
                      )}
                    >
                      {checked && <Check className="size-3.5 stroke-[2.75]" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[0.9375rem] font-medium text-ink">
                          {page.title}
                        </p>
                        {isInGroup && (
                          <Badge tone="quink" icon={<Users />}>
                            {groupLabel}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 font-serif text-sm text-graphite">
                        {page.content}
                      </p>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
}
