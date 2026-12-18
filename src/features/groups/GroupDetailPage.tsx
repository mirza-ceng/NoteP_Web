import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownUp,
  ArrowLeft,
  ChevronDown,
  CopyPlus,
  Crown,
  Eye,
  FolderMinus,
  KeyRound,
  LogOut,
  NotebookPen,
  Paperclip,
  Pencil,
  QrCode,
  Search,
  Trash2,
  UserMinus,
  UserRound,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { HighlightedText } from '@/components/HighlightedText';
import { PageContainer } from '@/components/layout/PageContainer';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Modal,
  SearchInput,
  Skeleton,
} from '@/components/ui';
import { useCurrentUser } from '@/features/auth/AuthContext';
import type { PageLocationState } from '@/features/notes/useResolvedPage';
import type {
  AssignableGroupRole,
  GroupMemberResponse,
  GroupResponse,
  PageResponse,
} from '@/types/api';
import {
  buildSearchSnippet,
  filterPagesByQuery,
  sortPages,
  type NoteSortBy,
} from '@/utils/searchHighlight';
import { GroupInvitesModal } from './GroupInvitesModal';
import {
  canChangeMemberRole,
  canCreateInvite,
  canKickMember,
  canManageInvites,
  canModeratePages,
  canTransferOwnership,
  getMyGroupRole,
  GROUP_ROLE_BADGE_TONE,
  GROUP_ROLE_LABELS,
} from './groupRoles';
import { getGroupInitial } from './GroupsListPage';
import { UpdateGroupPasswordModal } from './UpdateGroupPasswordModal';

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function getMemberInitials(member: Pick<GroupMemberResponse, 'name' | 'surName'>): string {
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

const ASSIGNABLE_ROLES: AssignableGroupRole[] = ['ADMIN', 'MEMBER', 'VIEWER'];

export function GroupDetailPage() {
  const { groupId: rawGroupId } = useParams<{ groupId: string }>();
  const groupId = parsePositiveInt(rawGroupId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();

  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [ownerLeaveBlockedOpen, setOwnerLeaveBlockedOpen] = useState(false);
  const [confirmDeleteGroupOpen, setConfirmDeleteGroupOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [invitesModalOpen, setInvitesModalOpen] = useState(false);

  const [kickTarget, setKickTarget] = useState<GroupMemberResponse | null>(null);
  const [transferTarget, setTransferTarget] = useState<GroupMemberResponse | null>(null);
  const [moderatePageTarget, setModeratePageTarget] = useState<PageResponse | null>(null);
  const [expandedMemberId, setExpandedMemberId] = useState<number | null>(null);
  const [updatingRoleUserId, setUpdatingRoleUserId] = useState<number | null>(null);
  const [copyingPageId, setCopyingPageId] = useState<number | null>(null);
  const [noteSearch, setNoteSearch] = useState('');
  const [noteSortBy, setNoteSortBy] = useState<NoteSortBy>('newest');

  useEffect(() => {
    setNoteSearch('');
    setExpandedMemberId(null);
  }, [groupId]);

  const groupQuery = useQuery({
    queryKey: queryKeys.groups.detail(groupId ?? 0),
    queryFn: ({ signal }) => groupsApi.getGroup(groupId!, signal),
    enabled: groupId !== null,
  });

  const rawPages = groupQuery.data?.pages;
  const trimmedNoteSearch = noteSearch.trim();
  const filteredPages = useMemo(() => {
    const list = rawPages ?? [];
    const matched = filterPagesByQuery(list, trimmedNoteSearch, { includeOwner: true });
    return sortPages(matched, noteSortBy);
  }, [rawPages, trimmedNoteSearch, noteSortBy]);

  const leaveMutation = useMutation({
    mutationFn: (id: number) => groupsApi.leaveGroup(id),
    onSuccess: async (_res, id) => {
      queryClient.setQueryData<GroupResponse[]>(queryKeys.groups.myGroups, (old) =>
        old ? old.filter((g) => g.id !== id) : old,
      );
      queryClient.removeQueries({ queryKey: queryKeys.groups.detail(id) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.myGroups, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList, refetchType: 'all' }),
      ]);
      setConfirmLeaveOpen(false);
      toast.success('Gruptan ayrıldınız.');
      navigate('/groups', { replace: true });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Gruptan ayrılınamadı.'));
    },
  });

  const deleteGroupMutation = useMutation({
    mutationFn: (id: number) => groupsApi.deleteGroup(id),
    onSuccess: async (_res, id) => {
      queryClient.setQueryData<GroupResponse[]>(queryKeys.groups.myGroups, (old) =>
        old ? old.filter((g) => g.id !== id) : old,
      );
      queryClient.removeQueries({ queryKey: queryKeys.groups.detail(id) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.all, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList, refetchType: 'all' }),
      ]);
      setConfirmDeleteGroupOpen(false);
      setOwnerLeaveBlockedOpen(false);
      toast.success('Grup başarıyla silindi.');
      navigate('/groups', { replace: true });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Grup silinemedi.'));
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: number; role: AssignableGroupRole }) =>
      groupsApi.updateMemberRole(groupId!, userId, { role }),
    onMutate: ({ userId }) => {
      setUpdatingRoleUserId(userId);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.myGroups, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId!), refetchType: 'all' }),
      ]);
      toast.success('Üye rolü güncellendi.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Üye rolü güncellenemedi.'));
    },
    onSettled: () => {
      setUpdatingRoleUserId(null);
    },
  });

  const kickMutation = useMutation({
    mutationFn: (userId: number) => groupsApi.kickMember(groupId!, userId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.myGroups, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId!), refetchType: 'all' }),
      ]);
      setKickTarget(null);
      toast.success('Üye gruptan çıkarıldı.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Üye gruptan çıkarılamadı.'));
    },
  });

  const transferMutation = useMutation({
    mutationFn: (newOwnerUserId: number) =>
      groupsApi.transferOwnership(groupId!, newOwnerUserId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.myGroups, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId!), refetchType: 'all' }),
      ]);
      setTransferTarget(null);
      toast.success('Grup kuruculuğu devredildi. Artık Yönetici rolündesiniz.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Kuruculuk devredilemedi.'));
    },
  });

  const moderateRemovePageMutation = useMutation({
    mutationFn: (pageId: number) =>
      groupsApi.removePageFromGroupByModerator(groupId!, pageId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId!), refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.pages(groupId!), refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList, refetchType: 'all' }),
      ]);
      setModeratePageTarget(null);
      toast.success('Not gruptan çıkarıldı.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Not gruptan çıkarılamadı.'));
    },
  });

  const copyPageMutation = useMutation({
    mutationFn: (pageId: number) => groupsApi.copyPageFromGroup(groupId!, pageId),
    onMutate: (pageId) => {
      setCopyingPageId(pageId);
    },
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
    onSettled: () => {
      setCopyingPageId(null);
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
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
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
  const myRole = getMyGroupRole(group, currentUser.id);
  const isGroupOwner = myRole === 'OWNER';
  const showInviteButton = canCreateInvite(myRole);
  const allowModerate = canModeratePages(myRole);

  const handleLeaveClick = () => {
    if (isGroupOwner && members.length > 1) {
      setOwnerLeaveBlockedOpen(true);
    } else {
      setConfirmLeaveOpen(true);
    }
  };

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
          {showInviteButton && (
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<QrCode className="size-4" />}
              onClick={() => setInvitesModalOpen(true)}
            >
              Davet Et (QR)
            </Button>
          )}
          {isGroupOwner && (
            <>
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<KeyRound className="size-4" />}
                onClick={() => setPasswordModalOpen(true)}
              >
                Grup Şifresini Güncelle
              </Button>
              <Button
                variant="danger"
                size="sm"
                leadingIcon={<Trash2 className="size-4" />}
                onClick={() => setConfirmDeleteGroupOpen(true)}
              >
                Grubu Sil
              </Button>
            </>
          )}
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<LogOut className="size-4" />}
            onClick={handleLeaveClick}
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
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="truncate text-title sm:text-[2.125rem]">{group.name}</h1>
            {myRole && (
              <Badge tone={GROUP_ROLE_BADGE_TONE[myRole]}>{GROUP_ROLE_LABELS[myRole]}</Badge>
            )}
          </div>
          <p className="mt-1 text-graphite">
            {members.length} üye, {pages.length} not
          </p>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        {/* Grup notları */}
        <section aria-labelledby="group-notes-heading" className="min-w-0">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="group-notes-heading" className="text-xl">
              Grup Notları
            </h2>
            <span className="text-sm text-graphite tabular-nums">
              {trimmedNoteSearch ? `${filteredPages.length} / ${pages.length} not` : `${pages.length} not`}
            </span>
          </div>

          {pages.length === 0 ? (
            <div className="rounded-sheet bg-sheet shadow-sheet">
              <EmptyState
                icon={<NotebookPen />}
                title="Bu grupta henüz not yok"
                description={
                  myRole === 'VIEWER'
                    ? 'Bu grupta izleyici rolündesiniz. Diğer üyeler not paylaştığında burada görüntülenecek.'
                    : 'Kişisel notlarınızdan birinin detay sayfasına girip “Gruba Ekle” seçeneğiyle bu çalışma grubuna bağlayabilirsiniz.'
                }
                action={
                  myRole !== 'VIEWER' ? (
                    <Button variant="secondary" onClick={() => navigate('/notes')}>
                      Notlarıma Git
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <SearchInput
                  value={noteSearch}
                  onChange={setNoteSearch}
                  ariaLabel="Grup notlarında ara"
                  placeholder="Başlık, içerik veya yazarda ara…"
                />
                <label className="relative inline-flex shrink-0 items-center">
                  <ArrowDownUp
                    aria-hidden
                    className="pointer-events-none absolute left-3 size-3.5 text-graphite"
                  />
                  <select
                    aria-label="Grup notlarını sırala"
                    value={noteSortBy}
                    onChange={(e) => setNoteSortBy(e.target.value as NoteSortBy)}
                    className="h-10 w-full rounded-control bg-sheet pr-3 pl-8 text-sm font-medium text-ink shadow-sheet focus:outline-2 focus:outline-quink sm:w-auto"
                  >
                    <option value="newest">En yeni</option>
                    <option value="oldest">En eski</option>
                    <option value="title-asc">Başlık (A–Z)</option>
                    <option value="title-desc">Başlık (Z–A)</option>
                  </select>
                </label>
              </div>

              {filteredPages.length === 0 ? (
                <div className="rounded-sheet bg-sheet shadow-sheet">
                  <EmptyState
                    icon={<Search />}
                    title="Eşleşen not bulunamadı"
                    description={`“${trimmedNoteSearch}” aramasıyla eşleşen bir grup notu yok.`}
                    action={
                      <Button variant="secondary" onClick={() => setNoteSearch('')}>
                        Aramayı temizle
                      </Button>
                    }
                  />
                </div>
              ) : (
                <ul className="space-y-3.5">
                  {filteredPages.map((page) => {
                    const isNoteOwner = page.ownerId === currentUser.id;
                    return (
                      <li key={page.id}>
                        <GroupNoteRow
                          page={page}
                          groupId={group.id}
                          searchQuery={trimmedNoteSearch}
                          isOwner={isNoteOwner}
                          canModerate={allowModerate && !isNoteOwner}
                          canFork={!isNoteOwner}
                          copying={copyingPageId === page.id && copyPageMutation.isPending}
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
                          onCopy={() => {
                            if (!copyPageMutation.isPending) {
                              copyPageMutation.mutate(page.id);
                            }
                          }}
                          onModerateRemove={() => setModeratePageTarget(page)}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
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
                const roleLabel = GROUP_ROLE_LABELS[member.role] ?? member.role;
                const roleTone = GROUP_ROLE_BADGE_TONE[member.role] ?? 'neutral';
                const showRoleSelect = canChangeMemberRole(myRole, member, currentUser.id);
                const showTransfer = canTransferOwnership(myRole, member, currentUser.id);
                const showKick = canKickMember(myRole, member, currentUser.id);
                const hasMemberActions = showRoleSelect || showTransfer || showKick;
                const isExpanded = hasMemberActions && expandedMemberId === member.id;
                const isUpdatingRole =
                  updatingRoleUserId === member.id && updateRoleMutation.isPending;

                return (
                  <li key={member.id} className="space-y-2.5 py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-sheet-sunk font-serif text-sm font-semibold text-ink"
                      >
                        {getMemberInitials(member)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p
                            className="truncate text-[0.9375rem] font-medium text-ink"
                            title={fullName}
                          >
                            {fullName}
                          </p>
                          <Badge tone={roleTone}>{roleLabel}</Badge>
                          {isSelf && <Badge tone="marker">Siz</Badge>}
                        </div>
                        <p className="truncate text-sm text-graphite" title={member.eMail}>
                          {member.eMail}
                        </p>
                      </div>

                      {hasMemberActions && (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-label={`${fullName} üye işlemlerini ${isExpanded ? 'gizle' : 'göster'}`}
                          title={isExpanded ? 'İşlemleri gizle' : 'Üye işlemleri'}
                          onClick={() =>
                            setExpandedMemberId((prev) => (prev === member.id ? null : member.id))
                          }
                          className="grid size-8 shrink-0 place-items-center rounded-control text-graphite transition-colors hover:bg-sheet-sunk hover:text-ink"
                        >
                          <ChevronDown
                            className={`size-4 transition-transform duration-150 ${isExpanded ? 'rotate-180 text-ink' : ''}`}
                          />
                        </button>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="flex flex-wrap items-center gap-2 rounded-control bg-sheet-sunk/65 px-2.5 py-2">
                        {showRoleSelect && (
                          <select
                            aria-label={`${fullName} rolünü değiştir`}
                            value={member.role}
                            disabled={isUpdatingRole || updateRoleMutation.isPending}
                            onChange={(e) => {
                              const nextRole = e.target.value as AssignableGroupRole;
                              if (nextRole !== member.role && !updateRoleMutation.isPending) {
                                updateRoleMutation.mutate({ userId: member.id, role: nextRole });
                              }
                            }}
                            className="h-8 rounded-control bg-sheet px-2 text-xs font-medium text-ink shadow-[inset_0_0_0_1px_var(--color-rule-strong)] focus:outline-2 focus:outline-quink disabled:opacity-50"
                          >
                            {ASSIGNABLE_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {GROUP_ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        )}

                        {showTransfer && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            leadingIcon={<Crown className="size-3.5" />}
                            onClick={() => setTransferTarget(member)}
                            aria-label={`Kuruculuğu ${fullName} üyesine devret`}
                            className="h-8 px-2 text-xs"
                          >
                            Devret
                          </Button>
                        )}

                        {showKick && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            leadingIcon={<UserMinus className="size-3.5" />}
                            onClick={() => setKickTarget(member)}
                            aria-label={`${fullName} üyesini gruptan at`}
                            className="h-8 px-2 text-xs text-danger hover:bg-danger-wash hover:text-danger"
                          >
                            At
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      {/* Modallar */}
      {showInviteButton && (
        <GroupInvitesModal
          open={invitesModalOpen}
          groupId={group.id}
          groupName={group.name}
          canManage={canManageInvites(myRole)}
          onClose={() => setInvitesModalOpen(false)}
        />
      )}

      {isGroupOwner && (
        <UpdateGroupPasswordModal
          open={passwordModalOpen}
          groupId={group.id}
          groupName={group.name}
          onClose={() => setPasswordModalOpen(false)}
        />
      )}

      {/* Kurucu ayrılma engeli yönlendirme modalı */}
      <Modal
        open={ownerLeaveBlockedOpen}
        onClose={() => {
          if (!deleteGroupMutation.isPending) setOwnerLeaveBlockedOpen(false);
        }}
        title="Önce kuruculuğu devretmelisiniz"
        description="Grupta başka üyeler varken kurucu doğrudan ayrılamaz. Sağdaki üye listesinden kuruculuğu başka bir üyeye devredebilir veya grubu tamamen silebilirsiniz."
        size="sm"
        dismissible={!deleteGroupMutation.isPending}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setOwnerLeaveBlockedOpen(false)}
              disabled={deleteGroupMutation.isPending}
            >
              Üyelere Dön
            </Button>
            <Button
              variant="danger"
              leadingIcon={<Trash2 className="size-4" />}
              onClick={() => {
                setOwnerLeaveBlockedOpen(false);
                setConfirmDeleteGroupOpen(true);
              }}
            >
              Grubu Sil
            </Button>
          </>
        }
      >
        <p className="text-sm text-graphite">
          Kuruculuğu devrettiğinizde rolünüz otomatik olarak <strong>Yönetici</strong> olur ve
          ardından gruptan ayrılabilirsiniz.
        </p>
      </Modal>

      {/* Normal ayrılma / tek üye kurucu ayrılma onayı */}
      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Gruptan ayrılınsın mı?"
        description={
          isGroupOwner && members.length <= 1
            ? `“${group.name}” grubundaki tek üyesiniz. Ayrıldığınızda grup otomatik olarak silinecek; kişisel notlarınız korunacaktır.`
            : `“${group.name}” grubundan ayrılacaksınız. Tekrar katılmak için davet kodu veya grup şifresi gerekecek.`
        }
        confirmLabel="Gruptan Ayrıl"
        loading={leaveMutation.isPending}
        onConfirm={() => {
          if (!leaveMutation.isPending) leaveMutation.mutate(group.id);
        }}
        onCancel={() => {
          if (!leaveMutation.isPending) setConfirmLeaveOpen(false);
        }}
      />

      {/* Grubu tamamen silme onayı */}
      <ConfirmDialog
        open={confirmDeleteGroupOpen}
        title="Grup tamamen silinsin mi?"
        description={`“${group.name}” grubu ve aktif davetleri kalıcı olarak silinecek. Üyelerin kişisel notları ve dosyaları silinmez.`}
        confirmLabel="Grubu Sil"
        loading={deleteGroupMutation.isPending}
        onConfirm={() => {
          if (!deleteGroupMutation.isPending) deleteGroupMutation.mutate(group.id);
        }}
        onCancel={() => {
          if (!deleteGroupMutation.isPending) setConfirmDeleteGroupOpen(false);
        }}
      />

      {/* Üye atma onayı */}
      <ConfirmDialog
        open={kickTarget !== null}
        title="Üye gruptan çıkarılsın mı?"
        description={
          kickTarget
            ? `${kickTarget.name} ${kickTarget.surName} bu gruptan çıkarılacak.`
            : undefined
        }
        confirmLabel="Gruptan At"
        loading={kickMutation.isPending}
        onConfirm={() => {
          if (kickTarget && !kickMutation.isPending) kickMutation.mutate(kickTarget.id);
        }}
        onCancel={() => {
          if (!kickMutation.isPending) setKickTarget(null);
        }}
      />

      {/* Kuruculuk devri onayı */}
      <ConfirmDialog
        open={transferTarget !== null}
        title="Kuruculuk devredilsin mi?"
        description={
          transferTarget
            ? `“${group.name}” grubunun kuruculuğu ${transferTarget.name} ${transferTarget.surName} üyesine devredilecek. Sizin rolünüz Yönetici (ADMIN) olarak güncellenecek.`
            : undefined
        }
        confirmLabel="Kuruculuğu Devret"
        tone="primary"
        loading={transferMutation.isPending}
        onConfirm={() => {
          if (transferTarget && !transferMutation.isPending) {
            transferMutation.mutate(transferTarget.id);
          }
        }}
        onCancel={() => {
          if (!transferMutation.isPending) setTransferTarget(null);
        }}
      />

      {/* Moderasyon: başkasının notunu gruptan çıkarma onayı */}
      <ConfirmDialog
        open={moderatePageTarget !== null}
        title="Not gruptan çıkarılsın mı?"
        description="Bu işlem notu yalnızca bu gruptan çıkarır; not sahibinin kişisel notu ve dosyaları silinmez."
        confirmLabel="Gruptan Çıkar"
        loading={moderateRemovePageMutation.isPending}
        onConfirm={() => {
          if (moderatePageTarget && !moderateRemovePageMutation.isPending) {
            moderateRemovePageMutation.mutate(moderatePageTarget.id);
          }
        }}
        onCancel={() => {
          if (!moderateRemovePageMutation.isPending) setModeratePageTarget(null);
        }}
      />
    </div>
  );
}

function GroupNoteRow({
  page,
  groupId,
  searchQuery,
  isOwner,
  canModerate,
  canFork,
  copying,
  onView,
  onEdit,
  onCopy,
  onModerateRemove,
}: {
  page: PageResponse;
  groupId: number;
  searchQuery: string;
  isOwner: boolean;
  canModerate: boolean;
  canFork: boolean;
  copying: boolean;
  onView: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onModerateRemove: () => void;
}) {
  const attachmentCount = page.attachments?.length ?? 0;
  const previewContent = searchQuery
    ? buildSearchSnippet(page.content, searchQuery)
    : page.content;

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
              <HighlightedText text={page.title} query={searchQuery} />
            </h3>
            {previewContent && (
              <p className="mt-2 line-clamp-2 font-serif text-[0.95rem] leading-[1.65] whitespace-pre-line text-graphite">
                <HighlightedText text={previewContent} query={searchQuery} />
              </p>
            )}
          </Link>

          <div className="mt-3 flex flex-wrap items-center gap-2.5 text-sm text-graphite">
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="size-3.5 text-pencil" />
              <span>
                <HighlightedText text={page.ownerName} query={searchQuery} />
              </span>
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
          {canFork && (
            <Button
              variant="ghost"
              size="sm"
              loading={copying}
              loadingText="Kopyalanıyor"
              leadingIcon={<CopyPlus className="size-3.5" />}
              onClick={onCopy}
              aria-label={`“${page.title}” notunu kendi notlarıma kopyala`}
            >
              Notlarıma Kopyala
            </Button>
          )}
          {canModerate && (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<FolderMinus className="size-3.5" />}
              onClick={onModerateRemove}
              aria-label={`“${page.title}” notunu gruptan çıkar`}
              className="text-danger hover:bg-danger-wash hover:text-danger"
            >
              Gruptan Çıkar
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
