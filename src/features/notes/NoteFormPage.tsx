import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, Users } from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { pagesApi } from '@/api/pagesApi';
import { queryKeys } from '@/api/queryKeys';
import { FormAlert } from '@/components/FormAlert';
import { PageContainer } from '@/components/layout/PageContainer';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  Textarea,
} from '@/components/ui';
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
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const isDirty = useMemo(() => {
    if (isCreateMode) {
      return title.trim().length > 0 || content.trim().length > 0;
    }
    if (!resolved.page) return false;
    return title !== resolved.page.title || content !== resolved.page.content;
  }, [isCreateMode, title, content, resolved.page]);

  const wordCount = useMemo(() => {
    const trimmed = content.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [content]);

  const estimatedMinutes = wordCount > 0 ? Math.max(1, Math.ceil(wordCount / 200)) : 0;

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
    onSuccess: async (_res, payload) => {
      if (isCreateMode) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.pages.myList,
          refetchType: 'all',
        });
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
        }

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList, refetchType: 'all' }),
          queryClient.invalidateQueries({ queryKey: queryKeys.groups.all, refetchType: 'all' }),
        ]);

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

  const triggerSubmit = useCallback(() => {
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
  }, [saveMutation, title, content]);

  const goBack = useCallback(() => {
    navigate(backHref, {
      state:
        !isCreateMode && resolved.page
          ? ({ page: resolved.page } satisfies PageLocationState)
          : undefined,
    });
  }, [navigate, backHref, isCreateMode, resolved.page]);

  const requestLeave = useCallback(() => {
    if (saveMutation.isPending) return;
    if (isDirty) {
      setConfirmLeaveOpen(true);
    } else {
      goBack();
    }
  }, [saveMutation.isPending, isDirty, goBack]);

  useEffect(() => {
    if (!isDirty || saveMutation.isPending || saveMutation.isSuccess) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, saveMutation.isPending, saveMutation.isSuccess]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        triggerSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerSubmit]);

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
    triggerSubmit();
  };

  return (
    <PageContainer
      title={isCreateMode ? 'Yeni not' : 'Notu düzenle'}
      actions={
        <button
          type="button"
          disabled={saveMutation.isPending}
          onClick={requestLeave}
          className="inline-flex h-10 items-center gap-2 rounded-control px-3 text-[0.9375rem] font-medium text-graphite hover:bg-sheet-sunk hover:text-ink disabled:opacity-50"
        >
          <ArrowLeft className="size-4" />
          {backLabel}
        </button>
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

        <div className="flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-graphite tabular-nums">
            <span>
              {wordCount} kelime{estimatedMinutes > 0 ? ` · ~${estimatedMinutes} dk okuma` : ''}
            </span>
            {isDirty && (
              <span className="inline-flex items-center gap-1 text-quink">
                • Kaydedilmedi
              </span>
            )}
            <span className="hidden text-pencil sm:inline">Ctrl+S ile kaydet</span>
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              disabled={saveMutation.isPending}
              onClick={requestLeave}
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
        </div>
      </form>

      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Kaydedilmemiş değişiklikler var"
        description="Bu sayfadan çıkarsanız yaptığınız değişiklikler kaybolacak. Yine de çıkmak istiyor musunuz?"
        confirmLabel="Çık ve Vazgeç"
        cancelLabel="Yazmaya Devam Et"
        onConfirm={() => {
          setConfirmLeaveOpen(false);
          goBack();
        }}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </PageContainer>
  );
}
