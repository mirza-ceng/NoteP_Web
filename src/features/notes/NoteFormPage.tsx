import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, Users } from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { pagesApi } from '@/api/pagesApi';
import { queryKeys } from '@/api/queryKeys';
import { FormAlert } from '@/components/FormAlert';
import { PageContainer } from '@/components/layout/PageContainer';
import { Badge, Button, EmptyState, ErrorState, Input, Skeleton, Textarea } from '@/components/ui';
import { useCurrentUser } from '@/features/auth/AuthContext';
import type { GroupResponse, PageRequest, PageResponse } from '@/types/api';
import {
  LIMITS,
  collectErrors,
  hasErrors,
  validateNoteContent,
  validateNoteTitle,
} from '@/utils/validators';
import { useResolvedPage, type PageLocationState } from './useResolvedPage';

type Field = 'title' | 'content';

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function NoteFormPage() {
  const { pageId: rawPageId, groupId: rawGroupId } = useParams<{
    pageId?: string;
    groupId?: string;
  }>();
  const isCreateMode = rawPageId === undefined;
  const pageId = parsePositiveInt(rawPageId);
  const groupId = parsePositiveInt(rawGroupId);
  const isGroupEditMode = !isCreateMode && groupId !== null;

  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const locationState = location.state as PageLocationState;

  const resolved = useResolvedPage(isCreateMode ? null : pageId, {
    statePage: locationState?.page ?? null,
    groupId,
  });

  const [title, setTitle] = useState(() => (isCreateMode ? '' : (resolved.page?.title ?? '')));
  const [content, setContent] = useState(() => (isCreateMode ? '' : (resolved.page?.content ?? '')));
  const [hydratedId, setHydratedId] = useState<number | null>(() =>
    isCreateMode ? null : (resolved.page?.id ?? null),
  );
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isCreateMode && resolved.page && hydratedId !== resolved.page.id) {
      setTitle(resolved.page.title);
      setContent(resolved.page.content);
      setHydratedId(resolved.page.id);
    }
  }, [isCreateMode, resolved.page, hydratedId]);

  const backHref = isGroupEditMode
    ? `/groups/${groupId}`
    : !isCreateMode && pageId
      ? `/notes/${pageId}`
      : '/notes';

  const backLabel = isGroupEditMode
    ? 'Gruba dön'
    : !isCreateMode && pageId
      ? 'Nota dön'
      : 'Notlara dön';

  const saveMutation = useMutation({
    mutationFn: async (payload: PageRequest) => {
      if (isCreateMode) {
        return pagesApi.createPage(payload);
      }
      if (isGroupEditMode && groupId && pageId) {
        return groupsApi.updateGroupPage(groupId, pageId, payload);
      }
      if (pageId) {
        return pagesApi.updatePage(pageId, payload);
      }
      throw new Error('Geçersiz not kimliği.');
    },
    onSuccess: (_res, payload) => {
      if (isCreateMode) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList });
        toast.success('Not oluşturuldu.');
        navigate('/notes', { replace: true });
        return;
      }

      if (pageId) {
        const updatedPage: PageResponse | undefined = resolved.page
          ? { ...resolved.page, title: payload.title, content: payload.content }
          : undefined;

        queryClient.setQueryData<PageResponse[]>(queryKeys.pages.myList, (old) =>
          old
            ? old.map((p) =>
                p.id === pageId ? { ...p, title: payload.title, content: payload.content } : p,
              )
            : old,
        );

        if (groupId) {
          queryClient.setQueryData<GroupResponse>(queryKeys.groups.detail(groupId), (old) =>
            old
              ? {
                  ...old,
                  pages: old.pages.map((p) =>
                    p.id === pageId ? { ...p, title: payload.title, content: payload.content } : p,
                  ),
                }
              : old,
          );
          void queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.groups.myGroups });
        }

        void queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList });
        void queryClient.invalidateQueries({ queryKey: queryKeys.groups.all });

        toast.success('Not güncellendi.');
        if (isGroupEditMode && groupId) {
          navigate(`/groups/${groupId}`, { replace: true });
        } else {
          navigate(`/notes/${pageId}`, {
            replace: true,
            state: updatedPage ? ({ page: updatedPage } satisfies PageLocationState) : undefined,
          });
        }
      }
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) {
          toast.error(error.message);
        }
        const fieldErrors: Partial<Record<Field, string>> = {};
        if (error.validationErrors.title) fieldErrors.title = error.validationErrors.title;
        if (error.validationErrors.content) fieldErrors.content = error.validationErrors.content;
        if (hasErrors(fieldErrors)) {
          setErrors(fieldErrors);
          return;
        }
      }
      setFormError(getErrorMessage(error, 'Not kaydedilemedi.'));
    },
  });

  if (!isCreateMode && (pageId === null || (rawGroupId !== undefined && groupId === null))) {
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

  if (!isCreateMode && resolved.isLoading) {
    return (
      <PageContainer title="Not yükleniyor">
        <div className="space-y-5 rounded-sheet bg-sheet p-6 shadow-sheet sm:p-8">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </PageContainer>
    );
  }

  if (!isCreateMode && resolved.isError) {
    return (
      <PageContainer title="Not düzenleme">
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <ErrorState
            title="Not yüklenemedi"
            description={getErrorMessage(resolved.error)}
            onRetry={resolved.refetch}
          />
        </div>
      </PageContainer>
    );
  }

  if (!isCreateMode && !resolved.page) {
    return (
      <PageContainer title="Not bulunamadı">
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <EmptyState
            title="Not bulunamadı"
            description="Bu not silinmiş olabilir veya erişim yetkiniz bulunmuyor."
            action={
              <Button variant="secondary" onClick={() => navigate(isGroupEditMode ? `/groups/${groupId}` : '/notes')}>
                {isGroupEditMode ? 'Gruba dön' : 'Notlara dön'}
              </Button>
            }
          />
        </div>
      </PageContainer>
    );
  }

  if (!isCreateMode && resolved.page && resolved.page.ownerId !== currentUser.id) {
    return (
      <PageContainer title="Salt-okunur not">
        <div className="rounded-sheet bg-sheet shadow-sheet">
          <EmptyState
            icon={<Lock />}
            title="Bu notu düzenleme yetkiniz yok"
            description="Yalnızca notun sahibi başlık veya içeriği değiştirebilir."
            action={
              <Button
                variant="secondary"
                onClick={() =>
                  navigate(`/notes/${resolved.page!.id}`, {
                    replace: true,
                    state: { page: resolved.page! } satisfies PageLocationState,
                  })
                }
              >
                Notu görüntüle
              </Button>
            }
          />
        </div>
      </PageContainer>
    );
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saveMutation.isPending) return;

    const nextErrors = collectErrors<Field>({
      title: validateNoteTitle(title),
      content: validateNoteContent(content),
    });
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) return;

    saveMutation.mutate({
      title: title.trim(),
      content: content.trim(),
    });
  };

  return (
    <PageContainer
      title={isCreateMode ? 'Yeni not' : 'Notu düzenle'}
      actions={
        <Link
          to={backHref}
          state={
            !isCreateMode && resolved.page
              ? ({ page: resolved.page } satisfies PageLocationState)
              : undefined
          }
          className="inline-flex h-10 items-center gap-2 rounded-control px-3 text-[0.9375rem] font-medium text-graphite hover:bg-sheet-sunk hover:text-ink"
        >
          <ArrowLeft className="size-4" />
          {backLabel}
        </Link>
      }
    >
      <form
        noValidate
        onSubmit={onSubmit}
        className="space-y-6 rounded-sheet bg-sheet p-5 shadow-sheet sm:p-8"
      >
        {isGroupEditMode && (
          <div className="flex items-center gap-2">
            <Badge tone="quink" icon={<Users />}>
              Grup notu düzenleniyor
            </Badge>
          </div>
        )}

        <FormAlert message={formError} />

        <Input
          label="Başlık"
          name="title"
          autoFocus={isCreateMode}
          placeholder="Örn. Hücre zarı ve madde taşınması"
          maxChars={LIMITS.noteTitleMax}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
          }}
          error={errors.title}
          disabled={saveMutation.isPending}
        />

        <Textarea
          label="İçerik"
          name="content"
          reading
          rows={14}
          placeholder="Notunuzu buraya yazın…"
          maxChars={LIMITS.noteContentMax}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (errors.content) setErrors((prev) => ({ ...prev, content: undefined }));
          }}
          error={errors.content}
          disabled={saveMutation.isPending}
        />

        <div className="flex flex-col-reverse gap-2.5 border-t border-rule pt-5 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            disabled={saveMutation.isPending}
            onClick={() =>
              navigate(backHref, {
                state:
                  !isCreateMode && resolved.page
                    ? ({ page: resolved.page } satisfies PageLocationState)
                    : undefined,
              })
            }
          >
            Vazgeç
          </Button>
          <Button
            type="submit"
            loading={saveMutation.isPending}
            loadingText={isCreateMode ? 'Oluşturuluyor' : 'Kaydediliyor'}
          >
            {isCreateMode ? 'Notu oluştur' : 'Değişiklikleri kaydet'}
          </Button>
        </div>
      </form>
    </PageContainer>
  );
}
