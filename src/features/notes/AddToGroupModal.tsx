import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Eye, Users } from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage } from '@/api/httpClient';
import { pagesApi } from '@/api/pagesApi';
import { queryKeys } from '@/api/queryKeys';
import { Badge, Button, ErrorState, Modal, Skeleton } from '@/components/ui';
import { useCurrentUser } from '@/features/auth/AuthContext';
import { canShareToGroup, getMyGroupRole } from '@/features/groups/groupRoles';
import type { PageResponse } from '@/types/api';

type AddToGroupModalProps = {
  open: boolean;
  pageId: number;
  pageTitle: string;
  existingGroupIds?: number[];
  onClose: () => void;
  onLinked?: (groupId: number) => void;
};

export function AddToGroupModal({
  open,
  pageId,
  pageTitle,
  existingGroupIds = [],
  onClose,
  onLinked,
}: AddToGroupModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);

  const groupsQuery = useQuery({
    queryKey: queryKeys.groups.myGroups,
    queryFn: ({ signal }) => groupsApi.getMyGroups(signal),
    enabled: open,
    staleTime: 0,
  });

  useEffect(() => {
    if (open) {
      void groupsQuery.refetch();
    }
    // Yalnızca modal açılışında taze liste çekilir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const groups = groupsQuery.data ?? [];
  const existingSet = useMemo(() => new Set(existingGroupIds), [existingGroupIds]);
  const availableGroups = useMemo(
    () =>
      groups.filter((g) => {
        if (existingSet.has(g.id)) return false;
        const myRole = getMyGroupRole(g, currentUser.id);
        return myRole ? canShareToGroup(myRole) : true;
      }),
    [groups, existingSet, currentUser.id],
  );

  useEffect(() => {
    if (!open) {
      setSelectedGroupId(null);
      return;
    }
    if (
      availableGroups.length > 0 &&
      (selectedGroupId === null || !availableGroups.some((g) => g.id === selectedGroupId))
    ) {
      setSelectedGroupId(availableGroups[0]!.id);
    } else if (availableGroups.length === 0) {
      setSelectedGroupId(null);
    }
  }, [open, availableGroups, selectedGroupId]);

  const linkMutation = useMutation({
    mutationFn: (groupId: number) => pagesApi.addPageToGroup(pageId, groupId),
    onSuccess: async (_res, groupId) => {
      queryClient.setQueryData<PageResponse[]>(queryKeys.pages.myList, (old) =>
        old
          ? old.map((p) =>
              p.id === pageId
                ? {
                    ...p,
                    groupIds: Array.from(new Set([...(p.groupIds ?? []), groupId])),
                  }
                : p,
            )
          : old,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.all, refetchType: 'all' }),
      ]);
      onLinked?.(groupId);
      toast.success('Not gruba eklendi.');
      onClose();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Not gruba eklenemedi.'));
    },
  });

  const hasNoGroups = groupsQuery.isSuccess && groups.length === 0;
  const hasAvailableGroups = groupsQuery.isSuccess && availableGroups.length > 0;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!linkMutation.isPending) onClose();
      }}
      title="Gruba Ekle"
      description={`“${pageTitle}” notunu paylaşmak istediğiniz çalışma grubunu seçin.`}
      dismissible={!linkMutation.isPending}
      footer={
        hasAvailableGroups ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={linkMutation.isPending}>
              Vazgeç
            </Button>
            <Button
              disabled={selectedGroupId === null}
              loading={linkMutation.isPending}
              loadingText="Ekleniyor"
              onClick={() => {
                if (selectedGroupId !== null && !linkMutation.isPending) {
                  linkMutation.mutate(selectedGroupId);
                }
              }}
            >
              Gruba Ekle
            </Button>
          </>
        ) : hasNoGroups ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Kapat
            </Button>
            <Button
              onClick={() => {
                onClose();
                navigate('/groups');
              }}
            >
              Gruplara Git
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
        )
      }
    >
      {groupsQuery.isLoading ? (
        <div aria-busy="true" className="space-y-2.5 py-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : groupsQuery.isError ? (
        <ErrorState
          title="Gruplar yüklenemedi"
          description={getErrorMessage(groupsQuery.error)}
          onRetry={() => void groupsQuery.refetch()}
          retrying={groupsQuery.isFetching}
          className="py-6"
        />
      ) : hasNoGroups ? (
        <div className="flex flex-col items-center rounded-control bg-sheet-sunk/70 px-4 py-7 text-center">
          <div className="mb-3 grid size-11 place-items-center rounded-full bg-sheet text-graphite shadow-sheet">
            <Users className="size-5" />
          </div>
          <p className="max-w-[36ch] text-[0.9375rem] font-medium text-ink">
            Hiç grubunuz yok. Önce bir grup oluşturun veya katılın.
          </p>
        </div>
      ) : (
        <div className="space-y-3 py-1">
          {!hasAvailableGroups && (
            <p className="rounded-control bg-sheet-sunk/70 px-3.5 py-2.5 text-sm text-graphite">
              Not paylaşabileceğiniz uygun bir grup kalmadı. (Paylaşılmış veya yalnızca izleyici olduğunuz gruplar seçilemez.)
            </p>
          )}
          <ul className="space-y-2">
            {groups.map((group) => {
              const memberCount = group.members?.length ?? 0;
              const noteCount = group.pages?.length ?? 0;
              const alreadyShared = existingSet.has(group.id);
              const myRole = getMyGroupRole(group, currentUser.id);
              const isViewerOnly = myRole === 'VIEWER';
              const disabled = alreadyShared || isViewerOnly;
              const checked = !disabled && selectedGroupId === group.id;
              return (
                <li key={group.id}>
                  <label
                    className={
                      disabled
                        ? 'flex cursor-default items-center gap-3 rounded-control bg-sheet-sunk/50 px-3.5 py-3 opacity-75 shadow-[inset_0_0_0_1px_var(--color-rule)]'
                        : 'flex cursor-pointer items-center gap-3 rounded-control px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--color-rule)] transition-colors hover:bg-sheet-sunk/50 has-checked:bg-quink-wash has-checked:shadow-[inset_0_0_0_2px_var(--color-quink)]'
                    }
                  >
                    <input
                      type="radio"
                      name="target-group"
                      disabled={disabled}
                      checked={checked}
                      onChange={() => setSelectedGroupId(group.id)}
                      className="accent-quink"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{group.name}</p>
                      <p className="text-sm text-graphite">
                        {memberCount} üye, {noteCount} not
                      </p>
                    </div>
                    {alreadyShared ? (
                      <Badge tone="neutral" icon={<CheckCircle2 />}>
                        Paylaşıldı
                      </Badge>
                    ) : isViewerOnly ? (
                      <Badge tone="neutral" icon={<Eye />}>
                        İzleyici
                      </Badge>
                    ) : null}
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
