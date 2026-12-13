import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { groupsApi } from '@/api/groupsApi';
import { pagesApi } from '@/api/pagesApi';
import { queryKeys } from '@/api/queryKeys';
import type { GroupResponse, PageResponse } from '@/types/api';

export type PageLocationState = {
  page?: PageResponse;
  fromGroupId?: number;
} | null;

function findPageInGroupsCache(
  queryClient: ReturnType<typeof useQueryClient>,
  pageId: number,
): PageResponse | undefined {
  // 1. Tekil grup detayı önbellekleri: ['groups', groupId]
  const allGroupsQueries = queryClient.getQueriesData<unknown>({ queryKey: queryKeys.groups.all });
  for (const [, data] of allGroupsQueries) {
    if (!data) continue;
    if (Array.isArray(data)) {
      for (const item of data) {
        if (!item || typeof item !== 'object') continue;
        // GroupResponse[] (my-groups)
        if ('pages' in item && Array.isArray((item as GroupResponse).pages)) {
          const found = (item as GroupResponse).pages.find((p) => p.id === pageId);
          if (found) return found;
        }
        // PageResponse[] (groups/{id}/pages)
        if ('title' in item && 'content' in item && (item as PageResponse).id === pageId) {
          return item as PageResponse;
        }
      }
    } else if (typeof data === 'object' && 'pages' in data && Array.isArray((data as GroupResponse).pages)) {
      const found = (data as GroupResponse).pages.find((p) => p.id === pageId);
      if (found) return found;
    }
  }
  return undefined;
}

/**
 * Tekil `GET /api/pages/{id}` endpoint'i olmadığından notu sırasıyla:
 * 1) `['pages', 'my-list']` sorgusundan,
 * 2) Varsa `groupId` sorgusundan / grup önbelleklerinden,
 * 3) Router `location.state.page` bilgisinden çözümler.
 */
export function useResolvedPage(
  pageId: number | null,
  options: { statePage?: PageResponse | null; groupId?: number | null } = {},
) {
  const queryClient = useQueryClient();
  const { statePage, groupId } = options;

  const myPagesQuery = useQuery({
    queryKey: queryKeys.pages.myList,
    queryFn: ({ signal }) => pagesApi.getMyPages(signal),
    enabled: pageId !== null,
  });

  const groupQuery = useQuery({
    queryKey: queryKeys.groups.detail(groupId ?? 0),
    queryFn: ({ signal }) => groupsApi.getGroup(groupId!, signal),
    enabled: pageId !== null && typeof groupId === 'number' && Number.isFinite(groupId) && groupId > 0,
  });

  const page = useMemo<PageResponse | null>(() => {
    if (pageId === null) return null;

    // Grup detayı sorgusu aktifse en güncel grup kopyasına öncelik ver
    if (groupQuery.data?.pages) {
      const fromGroup = groupQuery.data.pages.find((p) => p.id === pageId);
      if (fromGroup) return fromGroup;
    }

    if (myPagesQuery.data) {
      const fromMyList = myPagesQuery.data.find((p) => p.id === pageId);
      if (fromMyList) return fromMyList;
    }

    const fromCachedGroup = findPageInGroupsCache(queryClient, pageId);
    if (fromCachedGroup) return fromCachedGroup;

    if (statePage && statePage.id === pageId) return statePage;

    return null;
  }, [pageId, groupQuery.data, myPagesQuery.data, queryClient, statePage]);

  const waitingMyList = myPagesQuery.isLoading;
  const waitingGroup = groupId ? groupQuery.isLoading : false;

  return {
    page,
    isLoading: !page && (waitingMyList || waitingGroup),
    isError: !page && (myPagesQuery.isError || (Boolean(groupId) && groupQuery.isError)),
    error: groupQuery.error ?? myPagesQuery.error,
    refetch: () => {
      void myPagesQuery.refetch();
      if (groupId) void groupQuery.refetch();
    },
  };
}
