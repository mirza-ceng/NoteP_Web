import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CopyPlus, FolderMinus, FolderPlus, Pencil, Trash2, UserRound, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage } from '@/api/httpClient';
import { pagesApi } from '@/api/pagesApi';
import { queryKeys } from '@/api/queryKeys';
import { PageContainer } from '@/components/layout/PageContainer';
import {
  Badge,
  Button,
  Chip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/ui';
import { useCurrentUser } from '@/features/auth/AuthContext';
import { chatStore } from '@/features/assistant/chatStore';
import type { PageResponse } from '@/types/api';
import { AddToGroupModal } from './AddToGroupModal';
import { AttachmentSection } from './AttachmentSection';
import { attachmentSessionStore } from './attachmentSessionStore';
import { useResolvedPage, type PageLocationState } from './useResolvedPage';

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function NoteDetailPage() {
  const { pageId: rawPageId } = useParams<{ pageId: string }>();
  const pageId = parsePositiveInt(rawPageId);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const locationState = location.state as PageLocationState;

  const [addGroupOpen, setAddGroupOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const resolved = useResolvedPage(pageId, {
    statePage: locationState?.page ?? null,
    groupId: locationState?.fromGroupId ?? null,
  });

  const groupsQuery = useQuery({
    queryKey: queryKeys.groups.myGroups,
    queryFn: ({ signal }) => groupsApi.getMyGroups(signal),
  });

  const groupNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const g of groupsQuery.data ?? []) {
      map.set(g.id, g.name);
    }
    return map;
  }, [groupsQuery.data]);

  const deleteMutation = useMutation({
    mutationFn: (id: number) => pagesApi.deletePage(id),
    onSuccess: async (_res, id) => {
      attachmentSessionStore.clearPage(id);
      chatStore.removeSelectedPage(id);
      queryClient.setQueryData<PageResponse[]>(queryKeys.pages.myList, (old) =>
        old ? old.filter((p) => p.id !== id) : old,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.all, refetchType: 'all' }),
      ]);
      setConfirmDeleteOpen(false);
      toast.success('Not silindi.');
      navigate(locationState?.fromGroupId ? `/groups/${locationState.fromGroupId}` : '/notes', {
        replace: true,
      });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Not silinemedi.'));
    },
  });

  const removeFromGroupMutation = useMutation({
    mutationFn: ({ id, groupId }: { id: number; groupId?: number }) =>
      pagesApi.removePageFromGroup(id, groupId),
    onSuccess: async (_res, { id, groupId }) => {
      queryClient.setQueryData<PageResponse[]>(queryKeys.pages.myList, (old) =>
        old
          ? old.map((p) => {
              if (p.id !== id) return p;
              return {
                ...p,
                groupIds:
                  groupId !== undefined ? (p.groupIds ?? []).filter((gid) => gid !== groupId) : [],
              };
            })
          : old,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.all, refetchType: 'all' }),
      ]);
      toast.success(
        groupId !== undefined ? 'Not belirtilen gruptan çıkarıldı.' : 'Not tüm gruplardan çıkarıldı.',
      );
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Not gruptan çıkarılamadı.'));
    },
  });

  const copyFromGroupMutation = useMutation({
    mutationFn: ({ groupId, id }: { groupId: number; id: number }) =>
      groupsApi.copyPageFromGroup(groupId, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.pages.myList,
        refetchType: 'all',
      });
      toast.success("Not ekleriyle birlikte 'Notlarım' bölümüne kopyalandı.");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Not kopyalanamadı.'));
    },
  });

  const backTo = locationState?.fromGroupId ? `/groups/${locationState.fromGroupId}` : '/notes';
  const backLabel = locationState?.fromGroupId ? 'Gruba dön' : 'Notlara dön';

  if (pageId === null) {
    return (
      <PageContainer title="Not bulunamadı">
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <EmptyState
            title="Geçersiz not adresi"
            description="Aradığınız not bağlantısı geçerli değil."
            action={
              <Button variant="secondary" onClick={() => navigate('/notes')}>
                Notlara dön
              </Button>
            }
          />
        </div>
      </PageContainer>
    );
  }

  if (resolved.isLoading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-8 sm:py-10">
        <Skeleton className="mb-6 h-8 w-32" />
        <div className="space-y-5 rounded-sheet bg-sheet p-6 shadow-sheet sm:p-10">
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-40" />
          <div className="space-y-3 pt-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      </div>
    );
  }

  if (resolved.isError) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-8 sm:py-10">
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <ErrorState
            title="Not yüklenemedi"
            description={getErrorMessage(resolved.error)}
            onRetry={resolved.refetch}
          />
        </div>
      </div>
    );
  }

  if (!resolved.page) {
    return (
      <PageContainer title="Not bulunamadı">
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <EmptyState
            title="Not bulunamadı"
            description="Bu not silinmiş olabilir veya görüntüleme yetkiniz bulunmuyor."
            action={
              <Button variant="secondary" onClick={() => navigate(backTo)}>
                {backLabel}
              </Button>
            }
          />
        </div>
      </PageContainer>
    );
  }

  const page = resolved.page;
  const isOwner = page.ownerId === currentUser.id;
  const groupIds = page.groupIds ?? [];
  const forkGroupId = locationState?.fromGroupId ?? groupIds[0] ?? null;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-8 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          to={backTo}
          className="inline-flex h-9 items-center gap-2 rounded-control px-2.5 text-[0.9375rem] font-medium text-graphite hover:bg-sheet-sunk hover:text-ink"
        >
          <ArrowLeft className="size-4" />
          {backLabel}
        </Link>

        {!isOwner && forkGroupId !== null && (
          <Button
            variant="secondary"
            size="sm"
            loading={copyFromGroupMutation.isPending}
            loadingText="Kopyalanıyor"
            leadingIcon={<CopyPlus className="size-4" />}
            onClick={() => {
              if (!copyFromGroupMutation.isPending) {
                copyFromGroupMutation.mutate({ groupId: forkGroupId, id: page.id });
              }
            }}
          >
            Notlarıma Kopyala
          </Button>
        )}

        {isOwner && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<FolderPlus className="size-4" />}
              onClick={() => setAddGroupOpen(true)}
            >
              Gruba Ekle
            </Button>

            {groupIds.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                loading={removeFromGroupMutation.isPending}
                loadingText="Çıkarılıyor"
                leadingIcon={<FolderMinus className="size-4" />}
                onClick={() => {
                  if (!removeFromGroupMutation.isPending) {
                    removeFromGroupMutation.mutate(
                      groupIds.length === 1
                        ? { id: page.id, groupId: groupIds[0] }
                        : { id: page.id },
                    );
                  }
                }}
              >
                {groupIds.length === 1 ? 'Gruptan Çıkar' : 'Tüm Gruplardan Çıkar'}
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<Pencil className="size-4" />}
              onClick={() =>
                navigate(`/notes/${page.id}/edit`, {
                  state: { page } satisfies PageLocationState,
                })
              }
            >
              Düzenle
            </Button>

            <Button
              variant="danger"
              size="sm"
              leadingIcon={<Trash2 className="size-4" />}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              Sil
            </Button>
          </div>
        )}
      </div>

      <article className="rounded-sheet bg-sheet px-5 py-7 shadow-sheet sm:px-10 sm:py-10">
        <header className="border-b border-rule pb-5">
          {(groupIds.length > 0 || !isOwner) && (
            <div className="flex flex-wrap items-center gap-2">
              {groupIds.map((gid) => {
                const label = groupNameMap.get(gid) ?? `Grup #${gid}`;
                return (
                  <span
                    key={gid}
                    className="inline-flex items-center rounded-chip bg-quink-wash text-quink-deep"
                  >
                    <Chip
                      tone="quink"
                      icon={<Users />}
                      onClick={() => navigate(`/groups/${gid}`)}
                      title="Grup sayfasına git"
                      className={isOwner ? 'pr-1.5' : undefined}
                    >
                      {label}
                    </Chip>
                    {isOwner && (
                      <button
                        type="button"
                        disabled={removeFromGroupMutation.isPending}
                        aria-label={`“${label}” grubundan çıkar`}
                        title={`${label} grubundan çıkar`}
                        onClick={() => {
                          if (!removeFromGroupMutation.isPending) {
                            removeFromGroupMutation.mutate({ id: page.id, groupId: gid });
                          }
                        }}
                        className="mr-1 grid size-5 place-items-center rounded-full text-quink-deep hover:bg-quink/15 disabled:opacity-50"
                      >
                        <X className="size-3" />
                      </button>
                    )}
                  </span>
                );
              })}
              {!isOwner && <Badge tone="neutral">Salt-okunur</Badge>}
            </div>
          )}

          <h1 className="mt-2 text-[1.75rem] leading-tight sm:text-[2.25rem]">{page.title}</h1>

          {page.ownerName && (
            <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-graphite">
              <UserRound className="size-3.5 text-pencil" />
              <span>{page.ownerName}</span>
            </p>
          )}
        </header>

        <div className="prose-note mt-7 text-ink">{page.content}</div>
      </article>

      <AttachmentSection page={page} isOwner={isOwner} />

      {isOwner && (
        <>
          <AddToGroupModal
            open={addGroupOpen}
            pageId={page.id}
            pageTitle={page.title}
            existingGroupIds={groupIds}
            onClose={() => setAddGroupOpen(false)}
          />

          <ConfirmDialog
            open={confirmDeleteOpen}
            title="Not silinsin mi?"
            description={`“${page.title}” notu ve varsa ekli dosyaları kalıcı olarak silinecek.`}
            confirmLabel="Notu sil"
            loading={deleteMutation.isPending}
            onConfirm={() => {
              if (!deleteMutation.isPending) deleteMutation.mutate(page.id);
            }}
            onCancel={() => {
              if (!deleteMutation.isPending) setConfirmDeleteOpen(false);
            }}
          />
        </>
      )}
    </div>
  );
}
