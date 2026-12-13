import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, Plus, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import type { GroupResponse } from '@/types/api';
import { CreateGroupModal } from './CreateGroupModal';
import { JoinGroupModal } from './JoinGroupModal';

export function getGroupInitial(name: string): string {
  const first = name.trim()[0];
  return first ? first.toLocaleUpperCase('tr-TR') : 'G';
}

export function GroupsListPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<GroupResponse | null>(null);

  const groupsQuery = useQuery({
    queryKey: queryKeys.groups.myGroups,
    queryFn: ({ signal }) => groupsApi.getMyGroups(signal),
  });

  const leaveMutation = useMutation({
    mutationFn: (groupId: number) => groupsApi.leaveGroup(groupId),
    onSuccess: (_res, groupId) => {
      queryClient.setQueryData<GroupResponse[]>(queryKeys.groups.myGroups, (old) =>
        old ? old.filter((g) => g.id !== groupId) : old,
      );
      queryClient.removeQueries({ queryKey: queryKeys.groups.detail(groupId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups.myGroups });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList });
      setLeaveTarget(null);
      toast.success('Gruptan ayrıldınız.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Gruptan ayrılınamadı.'));
    },
  });

  const groups = groupsQuery.data ?? [];
  const subtitle =
    groupsQuery.isSuccess && groups.length > 0 ? `${groups.length} grup` : undefined;

  return (
    <PageContainer
      title="Gruplar"
      description={subtitle}
      actions={
        <>
          <Button
            variant="secondary"
            leadingIcon={<UserPlus className="size-4" />}
            onClick={() => setJoinOpen(true)}
          >
            Gruba Katıl
          </Button>
          <Button
            leadingIcon={<Plus className="size-4" />}
            onClick={() => setCreateOpen(true)}
          >
            Grup Oluştur
          </Button>
        </>
      }
    >
      {groupsQuery.isLoading ? (
        <GroupsGridSkeleton />
      ) : groupsQuery.isError ? (
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <ErrorState
            title="Gruplar yüklenemedi"
            description={getErrorMessage(groupsQuery.error)}
            onRetry={() => void groupsQuery.refetch()}
            retrying={groupsQuery.isFetching}
          />
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <EmptyState
            icon={<Users />}
            title="Henüz bir çalışma grubunda değilsiniz"
            description="Yeni bir şifreli grup oluşturup arkadaşlarınızı davet edebilir veya grup adıyla mevcut bir gruba katılabilirsiniz."
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button
                  variant="secondary"
                  leadingIcon={<UserPlus className="size-4" />}
                  onClick={() => setJoinOpen(true)}
                >
                  Gruba Katıl
                </Button>
                <Button
                  leadingIcon={<Plus className="size-4" />}
                  onClick={() => setCreateOpen(true)}
                >
                  Grup Oluştur
                </Button>
              </div>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {groups.map((group) => {
            const memberCount = group.members?.length ?? 0;
            const noteCount = group.pages?.length ?? 0;
            return (
              <li key={group.id} className="flex">
                <article className="flex w-full flex-col justify-between rounded-sheet bg-sheet p-5 shadow-sheet transition-shadow hover:shadow-[0_4px_16px_-6px_rgb(26_33_48/0.14),0_0_0_1px_var(--color-rule-strong)] sm:p-6">
                  <Link
                    to={`/groups/${group.id}`}
                    className="group flex items-start gap-4 rounded-control focus-visible:outline-offset-4"
                  >
                    <span
                      aria-hidden
                      className="grid size-12 shrink-0 place-items-center rounded-control bg-ink font-serif text-xl font-semibold text-sheet"
                    >
                      {getGroupInitial(group.name)}
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <h2 className="truncate text-[1.25rem] leading-snug text-ink group-hover:text-quink">
                        {group.name}
                      </h2>
                      <p className="mt-1 text-[0.9375rem] text-graphite">
                        {memberCount} üye, {noteCount} not
                      </p>
                    </div>
                  </Link>

                  <footer className="mt-5 flex items-center justify-between gap-2 border-t border-rule/80 pt-3.5">
                    <Link
                      to={`/groups/${group.id}`}
                      className="text-sm font-medium text-quink underline-offset-4 hover:underline"
                    >
                      Grubu aç
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      leadingIcon={<LogOut className="size-3.5" />}
                      onClick={() => setLeaveTarget(group)}
                      aria-label={`“${group.name}” grubundan ayrıl`}
                      className="text-graphite hover:bg-danger-wash hover:text-danger"
                    >
                      Gruptan Ayrıl
                    </Button>
                  </footer>
                </article>
              </li>
            );
          })}
        </ul>
      )}

      <CreateGroupModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <JoinGroupModal open={joinOpen} onClose={() => setJoinOpen(false)} />

      <ConfirmDialog
        open={leaveTarget !== null}
        title="Gruptan ayrılınsın mı?"
        description={
          leaveTarget
            ? `“${leaveTarget.name}” grubundan ayrılacaksınız. Tekrar katılmak için grup adı ve şifresi gerekecek.`
            : undefined
        }
        confirmLabel="Gruptan Ayrıl"
        loading={leaveMutation.isPending}
        onConfirm={() => {
          if (leaveTarget && !leaveMutation.isPending) {
            leaveMutation.mutate(leaveTarget.id);
          }
        }}
        onCancel={() => {
          if (!leaveMutation.isPending) setLeaveTarget(null);
        }}
      />
    </PageContainer>
  );
}

function GroupsGridSkeleton() {
  return (
    <div aria-busy="true" aria-label="Gruplar yükleniyor" className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="space-y-4 rounded-sheet bg-sheet p-6 shadow-sheet">
          <div className="flex items-center gap-4">
            <Skeleton className="size-12 rounded-control" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-3/5" />
              <Skeleton className="h-4 w-28" />
            </div>
          </div>
          <div className="flex justify-between pt-2">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-7 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}
