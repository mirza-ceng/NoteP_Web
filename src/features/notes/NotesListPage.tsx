import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownUp,
  FilePlus2,
  LayoutGrid,
  List,
  NotebookPen,
  Paperclip,
  Pencil,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/httpClient';
import { groupsApi } from '@/api/groupsApi';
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
  Input,
  Skeleton,
} from '@/components/ui';
import { useCurrentUser } from '@/features/auth/AuthContext';
import { chatStore } from '@/features/assistant/chatStore';
import type { PageResponse } from '@/types/api';
import { cn } from '@/utils/cn';
import { buildSearchSnippet, splitBySearchQuery } from '@/utils/searchHighlight';
import { attachmentSessionStore } from './attachmentSessionStore';
import type { PageLocationState } from './useResolvedPage';

type NoteViewMode = 'grid' | 'list';
type NoteSortBy = 'newest' | 'oldest' | 'title-asc' | 'title-desc';

const VIEW_STORAGE_KEY = 'notep_notes_view';
const SORT_STORAGE_KEY = 'notep_notes_sort';

function readViewMode(): NoteViewMode {
  try {
    const raw = localStorage.getItem(VIEW_STORAGE_KEY);
    return raw === 'list' || raw === 'grid' ? raw : 'grid';
  } catch {
    return 'grid';
  }
}

function readSortBy(): NoteSortBy {
  try {
    const raw = localStorage.getItem(SORT_STORAGE_KEY);
    if (raw === 'newest' || raw === 'oldest' || raw === 'title-asc' || raw === 'title-desc') {
      return raw;
    }
    return 'newest';
  } catch {
    return 'newest';
  }
}

export function NotesListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<NoteViewMode>(readViewMode);
  const [sortBy, setSortBy] = useState<NoteSortBy>(readSortBy);
  const [deleteTarget, setDeleteTarget] = useState<PageResponse | null>(null);

  const handleViewChange = (next: NoteViewMode) => {
    setViewMode(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Yoksay
    }
  };

  const handleSortChange = (next: NoteSortBy) => {
    setSortBy(next);
    try {
      localStorage.setItem(SORT_STORAGE_KEY, next);
    } catch {
      // Yoksay
    }
  };

  const pagesQuery = useQuery({
    queryKey: queryKeys.pages.myList,
    queryFn: ({ signal }) => pagesApi.getMyPages(signal),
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
    mutationFn: (pageId: number) => pagesApi.deletePage(pageId),
    onSuccess: async (_res, pageId) => {
      attachmentSessionStore.clearPage(pageId);
      chatStore.removeSelectedPage(pageId);
      queryClient.setQueryData<PageResponse[]>(queryKeys.pages.myList, (old) =>
        old ? old.filter((p) => p.id !== pageId) : old,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList, refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.all, refetchType: 'all' }),
      ]);
      setDeleteTarget(null);
      toast.success('Not silindi.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Not silinemedi.'));
    },
  });

  const pages = pagesQuery.data ?? [];
  const normalizedQuery = search.trim().toLocaleLowerCase('tr-TR');

  const filteredAndSortedPages = useMemo(() => {
    const matched = normalizedQuery
      ? pages.filter(
          (p) =>
            p.title.toLocaleLowerCase('tr-TR').includes(normalizedQuery) ||
            p.content.toLocaleLowerCase('tr-TR').includes(normalizedQuery),
        )
      : pages;

    const sorted = [...matched];
    sorted.sort((a, b) => {
      if (sortBy === 'newest') return b.id - a.id;
      if (sortBy === 'oldest') return a.id - b.id;
      if (sortBy === 'title-asc') return a.title.localeCompare(b.title, 'tr-TR');
      return b.title.localeCompare(a.title, 'tr-TR');
    });
    return sorted;
  }, [pages, normalizedQuery, sortBy]);

  const subtitle = pagesQuery.isSuccess
    ? pages.length > 0
      ? normalizedQuery
        ? `${filteredAndSortedPages.length} / ${pages.length} not`
        : `${pages.length} not`
      : undefined
    : undefined;

  return (
    <PageContainer
      title="Notlar"
      description={subtitle}
      actions={
        pages.length > 0 ? (
          <Button
            leadingIcon={<FilePlus2 className="size-4" />}
            onClick={() => navigate('/notes/new')}
          >
            Yeni Not
          </Button>
        ) : undefined
      }
    >
      {pagesQuery.isLoading ? (
        <NotesGridSkeleton />
      ) : pagesQuery.isError ? (
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <ErrorState
            title="Notlar yüklenemedi"
            description={getErrorMessage(pagesQuery.error)}
            onRetry={() => void pagesQuery.refetch()}
            retrying={pagesQuery.isFetching}
          />
        </div>
      ) : pages.length === 0 ? (
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <EmptyState
            icon={<NotebookPen />}
            title="Henüz notunuz yok"
            description="Ders notlarınızı veya çalışma özetlerinizi yazın; istediğiniz zaman bir gruba bağlayabilir ya da asistana bağlam olarak seçebilirsiniz."
            action={
              <Button
                leadingIcon={<FilePlus2 className="size-4" />}
                onClick={() => navigate('/notes/new')}
              >
                İlk Notu Oluştur
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Input
                type="search"
                aria-label="Notlarda ara"
                placeholder="Başlık veya içerikte ara…"
                leadingIcon={<Search />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Aramayı temizle"
                  className="absolute inset-y-1.5 right-1.5 grid w-8 place-items-center rounded-control text-graphite hover:bg-sheet-sunk hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative inline-flex items-center">
                <ArrowDownUp
                  aria-hidden
                  className="pointer-events-none absolute left-3 size-3.5 text-graphite"
                />
                <select
                  aria-label="Notları sırala"
                  value={sortBy}
                  onChange={(e) => handleSortChange(e.target.value as NoteSortBy)}
                  className="h-10 rounded-control bg-sheet pr-3 pl-8 text-sm font-medium text-ink shadow-sheet focus:outline-2 focus:outline-quink"
                >
                  <option value="newest">En yeni</option>
                  <option value="oldest">En eski</option>
                  <option value="title-asc">Başlık (A–Z)</option>
                  <option value="title-desc">Başlık (Z–A)</option>
                </select>
              </label>

              <div
                role="group"
                aria-label="Görünüm modu"
                className="inline-flex h-10 items-center rounded-control bg-sheet-sunk p-1"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === 'grid'}
                  aria-label="Kart görünümü"
                  title="Kart görünümü"
                  onClick={() => handleViewChange('grid')}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium transition-colors',
                    viewMode === 'grid'
                      ? 'bg-sheet text-ink shadow-sheet'
                      : 'text-graphite hover:text-ink',
                  )}
                >
                  <LayoutGrid className="size-3.5" />
                  <span className="hidden sm:inline">Kartlar</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'list'}
                  aria-label="Liste görünümü"
                  title="Liste görünümü"
                  onClick={() => handleViewChange('list')}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium transition-colors',
                    viewMode === 'list'
                      ? 'bg-sheet text-ink shadow-sheet'
                      : 'text-graphite hover:text-ink',
                  )}
                >
                  <List className="size-3.5" />
                  <span className="hidden sm:inline">Liste</span>
                </button>
              </div>
            </div>
          </div>

          {filteredAndSortedPages.length === 0 ? (
            <div className="rounded-sheet bg-sheet shadow-sheet">
              <EmptyState
                icon={<Search />}
                title="Eşleşen not bulunamadı"
                description={`“${search.trim()}” aramasıyla eşleşen bir not yok.`}
                action={
                  <Button variant="secondary" onClick={() => setSearch('')}>
                    Aramayı temizle
                  </Button>
                }
              />
            </div>
          ) : viewMode === 'grid' ? (
            <ul className="grid gap-4 sm:grid-cols-2">
              {filteredAndSortedPages.map((page) => (
                <li key={page.id} className="flex">
                  <NoteCard
                    page={page}
                    searchQuery={search.trim()}
                    groupNameMap={groupNameMap}
                    isOwner={page.ownerId === currentUser.id}
                    onOpenGroup={(groupId) => navigate(`/groups/${groupId}`)}
                    onEdit={() =>
                      navigate(`/notes/${page.id}/edit`, {
                        state: { page } satisfies PageLocationState,
                      })
                    }
                    onDelete={() => setDeleteTarget(page)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-rule overflow-hidden rounded-sheet bg-sheet shadow-sheet">
              {filteredAndSortedPages.map((page) => (
                <li key={page.id}>
                  <NoteListRow
                    page={page}
                    searchQuery={search.trim()}
                    groupNameMap={groupNameMap}
                    isOwner={page.ownerId === currentUser.id}
                    onOpenGroup={(groupId) => navigate(`/groups/${groupId}`)}
                    onEdit={() =>
                      navigate(`/notes/${page.id}/edit`, {
                        state: { page } satisfies PageLocationState,
                      })
                    }
                    onDelete={() => setDeleteTarget(page)}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Not silinsin mi?"
        description={
          deleteTarget
            ? `“${deleteTarget.title}” notu ve varsa ekli dosyaları kalıcı olarak silinecek.`
            : undefined
        }
        confirmLabel="Notu sil"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget && !deleteMutation.isPending) {
            deleteMutation.mutate(deleteTarget.id);
          }
        }}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
      />
    </PageContainer>
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const segments = splitBySearchQuery(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark key={idx} className="rounded-[3px] bg-marker/90 px-0.5 text-marker-ink">
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </>
  );
}

type NoteItemProps = {
  page: PageResponse;
  searchQuery: string;
  groupNameMap: Map<number, string>;
  isOwner: boolean;
  onOpenGroup: (groupId: number) => void;
  onEdit: () => void;
  onDelete: () => void;
};

function NoteCard({
  page,
  searchQuery,
  groupNameMap,
  isOwner,
  onOpenGroup,
  onEdit,
  onDelete,
}: NoteItemProps) {
  const attachmentCount = page.attachments?.length ?? 0;
  const groupIds = page.groupIds ?? [];
  const previewContent = searchQuery
    ? buildSearchSnippet(page.content, searchQuery)
    : page.content;

  return (
    <article className="flex w-full flex-col justify-between rounded-sheet bg-sheet p-5 shadow-sheet transition-shadow hover:shadow-[0_4px_16px_-6px_rgb(26_33_48/0.14),0_0_0_1px_var(--color-rule-strong)] sm:p-6">
      <Link
        to={`/notes/${page.id}`}
        state={{ page } satisfies PageLocationState}
        className="group block min-w-0 flex-1 rounded-control focus-visible:outline-offset-4"
      >
        <h2 className="line-clamp-2 text-[1.25rem] leading-snug text-ink group-hover:text-quink">
          <HighlightedText text={page.title} query={searchQuery} />
        </h2>
        <p className="mt-2.5 line-clamp-3 font-serif text-[0.96875rem] leading-[1.68] whitespace-pre-line text-graphite">
          <HighlightedText text={previewContent} query={searchQuery} />
        </p>
      </Link>

      <footer className="mt-5 flex items-center justify-between gap-2 border-t border-rule/80 pt-3.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {groupIds.map((gid) => (
            <Chip
              key={gid}
              tone="quink"
              icon={<Users />}
              onClick={() => onOpenGroup(gid)}
              title="Grubu görüntüle"
            >
              {groupNameMap.get(gid) ?? `Grup #${gid}`}
            </Chip>
          ))}
          {attachmentCount > 0 && (
            <Badge tone="neutral" icon={<Paperclip />}>
              {attachmentCount} ek
            </Badge>
          )}
        </div>

        {isOwner && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<Pencil className="size-3.5" />}
              onClick={onEdit}
              aria-label={`“${page.title}” notunu düzenle`}
            >
              Düzenle
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onDelete}
              aria-label={`“${page.title}” notunu sil`}
              title="Notu sil"
              className="size-8 text-graphite hover:bg-danger-wash hover:text-danger"
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        )}
      </footer>
    </article>
  );
}

function NoteListRow({
  page,
  searchQuery,
  groupNameMap,
  isOwner,
  onOpenGroup,
  onEdit,
  onDelete,
}: NoteItemProps) {
  const attachmentCount = page.attachments?.length ?? 0;
  const groupIds = page.groupIds ?? [];
  const previewContent = searchQuery
    ? buildSearchSnippet(page.content, searchQuery, { headThreshold: 55, contextBefore: 35, maxLength: 140 })
    : page.content;

  return (
    <article className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-sheet-sunk/45 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0 flex-1">
        <Link
          to={`/notes/${page.id}`}
          state={{ page } satisfies PageLocationState}
          className="group block rounded-control focus-visible:outline-offset-4"
        >
          <h2 className="truncate text-[1.0625rem] leading-snug text-ink group-hover:text-quink">
            <HighlightedText text={page.title} query={searchQuery} />
          </h2>
          {previewContent && (
            <p className="mt-0.5 truncate font-serif text-sm text-graphite">
              <HighlightedText text={previewContent} query={searchQuery} />
            </p>
          )}
        </Link>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
        {groupIds.map((gid) => (
          <Chip
            key={gid}
            tone="quink"
            icon={<Users />}
            onClick={() => onOpenGroup(gid)}
            title="Grubu görüntüle"
          >
            {groupNameMap.get(gid) ?? `Grup #${gid}`}
          </Chip>
        ))}
        {attachmentCount > 0 && (
          <Badge tone="neutral" icon={<Paperclip />}>
            {attachmentCount} ek
          </Badge>
        )}
        {isOwner && (
          <div className="ml-1 flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={onEdit}
              aria-label={`“${page.title}” notunu düzenle`}
              title="Düzenle"
              className="size-8"
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onDelete}
              aria-label={`“${page.title}” notunu sil`}
              title="Notu sil"
              className="size-8 text-graphite hover:bg-danger-wash hover:text-danger"
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        )}
      </div>
    </article>
  );
}

function NotesGridSkeleton() {
  return (
    <div aria-busy="true" aria-label="Notlar yükleniyor" className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="space-y-3 rounded-sheet bg-sheet p-6 shadow-sheet">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/5" />
          <div className="flex justify-between pt-3">
            <Skeleton className="h-6 w-20 rounded-chip" />
            <Skeleton className="h-7 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}
