import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Eye,
  KeyRound,
  LogOut,
  NotebookPen,
  Paperclip,
  Pencil,
  UserRound,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { PageContainer } from '@/components/layout/PageContainer';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/ui';
import { useCurrentUser } from '@/features/auth/AuthContext';
import type { PageLocationState } from '@/features/notes/useResolvedPage';
import type { GroupResponse, PageResponse, UserResponse } from '@/types/api';
import { getGroupInitial } from './GroupsListPage';
import { UpdateGroupPasswordModal } from './UpdateGroupPasswordModal';

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function getMemberInitials(member: UserResponse): string {
  const full = `${member.name} ${member.surName}`.trim();
  return (
    full
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toLocaleUpperCase('tr-TR'))
      .join('') || '?'
  );
}

export function GroupDetailPage() {
  const { groupId: rawGroupId } = useParams<{ groupId: string }>();
  const groupId = parsePositiveInt(rawGroupId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const groupQuery = useQuery({
    queryKey: queryKeys.groups.detail(groupId ?? 0),
    queryFn: ({ signal }) => groupsApi.getGroup(groupId!, signal),
    enabled: groupId !== null,
  });

  const leaveMutation = useMutation({
    mutationFn: (id: number) => groupsApi.leaveGroup(id),
    onSuccess: (_res, id) => {
      queryClient.setQueryData<GroupResponse[]>(queryKeys.groups.myGroups, (old) =>
        old ? old.filter((g) => g.id !== id) : old,
      );
      queryClient.removeQueries({ queryKey: queryKeys.groups.detail(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups.myGroups });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList });
      setConfirmLeaveOpen(false);
      toast.success('Gruptan ayrıldınız.');
      navigate('/groups', { replace: true });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Gruptan ayrılınamadı.'));
    },
  });

  if (groupId === null) {
    return (
      <PageContainer title="Grup bulunamadı">
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <EmptyState
            title="Geçersiz grup adresi"
            description="Aradığınız grup bağlantısı geçerli değil."
            action={
              <Button variant="secondary" onClick={() => navigate('/groups')}>
                Gruplara dön
              </Button>
            }
          />
        </div>
      </PageContainer>
    );
  }

  if (groupQuery.isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
        <Skeleton className="mb-6 h-8 w-32" />
        <div className="mb-8 flex items-center gap-4">
          <Skeleton className="size-14 rounded-control" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
          <div className="space-y-4">
            <Skeleton className="h-32 w-full rounded-sheet" />
            <Skeleton className="h-32 w-full rounded-sheet" />
          </div>
          <Skeleton className="h-64 w-full rounded-sheet" />
        </div>
      </div>
    );
  }

  if (groupQuery.isError || !groupQuery.data) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
        <div className="mb-6">
          <Link
            to="/groups"
            className="inline-flex h-9 items-center gap-2 rounded-control px-2.5 text-[0.9375rem] font-medium text-graphite hover:bg-sheet-sunk hover:text-ink"
          >
            <ArrowLeft className="size-4" />
            Gruplara dön
          </Link>
        </div>
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <ErrorState
            title="Grup bilgileri yüklenemedi"
            description={getErrorMessage(groupQuery.error)}
            onRetry={() => void groupQuery.refetch()}
            retrying={groupQuery.isFetching}
          />
        </div>
      </div>
    );
  }

  const group = groupQuery.data;
  const members = group.members ?? [];
  const pages = group.pages ?? [];
  const isGroupOwner = group.ownerId != null && group.ownerId === currentUser.id;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/groups"
          className="inline-flex h-9 items-center gap-2 rounded-control px-2.5 text-[0.9375rem] font-medium text-graphite hover:bg-sheet-sunk hover:text-ink"
        >
          <ArrowLeft className="size-4" />
          Gruplara dön
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {isGroupOwner && (
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<KeyRound className="size-4" />}
              onClick={() => setPasswordModalOpen(true)}
            >
              Grup Şifresini Güncelle
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<LogOut className="size-4" />}
            onClick={() => setConfirmLeaveOpen(true)}
            className="text-danger hover:text-danger"
          >
            Gruptan Ayrıl
          </Button>
        </div>
      </div>

      <header className="mb-8 flex items-center gap-4">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-control bg-ink font-serif text-2xl font-semibold text-sheet"
        >
          {getGroupInitial(group.name)}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-title sm:text-[2.125rem]">{group.name}</h1>
          <p className="mt-1 text-graphite">
            {members.length} üye, {pages.length} not
          </p>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
        {/* Grup notları */}
        <section aria-labelledby="group-notes-heading" className="min-w-0">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="group-notes-heading" className="text-xl">
              Grup Notları
            </h2>
            <span className="text-sm text-graphite tabular-nums">{pages.length} not</span>
          </div>

          {pages.length === 0 ? (
            <div className="rounded-sheet bg-sheet shadow-sheet">
              <EmptyState
                icon={<NotebookPen />}
                title="Bu grupta henüz not yok"
                description="Kişisel notlarınızdan birinin detay sayfasına girip “Gruba Ekle” seçeneğiyle bu çalışma grubuna bağlayabilirsiniz."
                action={
                  <Button variant="secondary" onClick={() => navigate('/notes')}>
                    Notlarıma Git
                  </Button>
                }
              />
            </div>
          ) : (
            <ul className="space-y-3.5">
              {pages.map((page) => (
                <li key={page.id}>
                  <GroupNoteRow
                    page={page}
                    groupId={group.id}
                    isOwner={page.ownerId === currentUser.id}
                    onView={() =>
                      navigate(`/notes/${page.id}`, {
                        state: { page, fromGroupId: group.id } satisfies PageLocationState,
                      })
                    }
                    onEdit={() =>
                      navigate(`/groups/${group.id}/pages/${page.id}/edit`, {
                        state: { page, fromGroupId: group.id } satisfies PageLocationState,
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Grup üyeleri */}
        <aside
          aria-labelledby="group-members-heading"
          className="rounded-sheet bg-sheet p-5 shadow-sheet sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-graphite" />
              <h2 id="group-members-heading" className="text-lg">
                Üyeler
              </h2>
            </div>
            <span className="text-sm text-graphite tabular-nums">{members.length}</span>
          </div>

          {members.length === 0 ? (
            <p className="text-sm text-graphite">Üye bilgisi bulunamadı.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {members.map((member) => {
                const fullName = `${member.name} ${member.surName}`.trim();
                const isSelf = member.id === currentUser.id;
                const isFounder = group.ownerId != null && member.id === group.ownerId;
                return (
                  <li key={member.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span
                      aria-hidden
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-sheet-sunk font-serif text-sm font-semibold text-ink"
                    >
                      {getMemberInitials(member)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-[0.9375rem] font-medium text-ink" title={fullName}>
                          {fullName}
                        </p>
                        {isFounder && <Badge tone="quink">Kurucu</Badge>}
                        {isSelf && <Badge tone="marker">Siz</Badge>}
                      </div>
                      <p className="truncate text-sm text-graphite" title={member.eMail}>
                        {member.eMail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      {isGroupOwner && (
        <UpdateGroupPasswordModal
          open={passwordModalOpen}
          groupId={group.id}
          groupName={group.name}
          onClose={() => setPasswordModalOpen(false)}
        />
      )}

      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Gruptan ayrılınsın mı?"
        description={`“${group.name}” grubundan ayrılacaksınız. Tekrar katılmak için grup adı ve şifresi gerekecek.`}
        confirmLabel="Gruptan Ayrıl"
        loading={leaveMutation.isPending}
        onConfirm={() => {
          if (!leaveMutation.isPending) leaveMutation.mutate(group.id);
        }}
        onCancel={() => {
          if (!leaveMutation.isPending) setConfirmLeaveOpen(false);
        }}
      />
    </div>
  );
}

function GroupNoteRow({
  page,
  groupId,
  isOwner,
  onView,
  onEdit,
}: {
  page: PageResponse;
  groupId: number;
  isOwner: boolean;
  onView: () => void;
  onEdit: () => void;
}) {
  const attachmentCount = page.attachments?.length ?? 0;

  return (
    <article className="rounded-sheet bg-sheet p-5 shadow-sheet transition-shadow hover:shadow-[0_4px_16px_-6px_rgb(26_33_48/0.14),0_0_0_1px_var(--color-rule-strong)] sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <Link
            to={`/notes/${page.id}`}
            state={{ page, fromGroupId: groupId } satisfies PageLocationState}
            className="group block rounded-control focus-visible:outline-offset-4"
          >
            <h3 className="text-[1.2rem] leading-snug text-ink group-hover:text-quink">
              {page.title}
            </h3>
            {page.content && (
              <p className="mt-2 line-clamp-2 font-serif text-[0.95rem] leading-[1.65] whitespace-pre-line text-graphite">
                {page.content}
              </p>
            )}
          </Link>

          <div className="mt-3 flex flex-wrap items-center gap-2.5 text-sm text-graphite">
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="size-3.5 text-pencil" />
              <span>{page.ownerName}</span>
            </span>
            {isOwner && <Badge tone="quink">Sizin notunuz</Badge>}
            {attachmentCount > 0 && (
              <Badge tone="neutral" icon={<Paperclip />}>
                {attachmentCount} ek
              </Badge>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pt-0.5">
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<Eye className="size-3.5" />}
            onClick={onView}
          >
            Görüntüle
          </Button>
          {isOwner && (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<Pencil className="size-3.5" />}
              onClick={onEdit}
              aria-label={`“${page.title}” grup notunu düzenle`}
            >
              Düzenle
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
