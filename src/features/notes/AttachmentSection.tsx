import { useRef, useState, type ChangeEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  File as FileGenericIcon,
  FileImage,
  FileText,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/httpClient';
import { pagesApi } from '@/api/pagesApi';
import { queryKeys } from '@/api/queryKeys';
import { FormAlert } from '@/components/FormAlert';
import { Button, ConfirmDialog } from '@/components/ui';
import type { AttachmentResponse, PageResponse } from '@/types/api';
import { formatFileSize } from '@/utils/formatters';
import { validateFileSize } from '@/utils/validators';
import {
  attachmentSessionStore,
  resolveAttachmentUrl,
  useSessionAttachments,
} from './attachmentSessionStore';

type AttachmentSectionProps = {
  page: PageResponse;
  isOwner: boolean;
};

function AttachmentIcon({ mimeType }: { mimeType: string | null | undefined }) {
  const mime = (mimeType ?? '').toLowerCase();
  if (mime.startsWith('image/')) {
    return <FileImage className="size-5 text-quink" />;
  }
  if (mime === 'application/pdf' || mime.endsWith('/pdf')) {
    return <FileText className="size-5 text-danger" />;
  }
  return <FileGenericIcon className="size-5 text-graphite" />;
}

export function AttachmentSection({ page, isOwner }: AttachmentSectionProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [clientFileError, setClientFileError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AttachmentResponse | null>(null);

  const attachments = useSessionAttachments(page.id, page.attachments);

  const uploadMutation = useMutation({
    mutationFn: (file: File) => pagesApi.uploadAttachment(page.id, file),
    onSuccess: (created) => {
      setClientFileError(null);
      attachmentSessionStore.recordAdded(page.id, created);

      queryClient.setQueryData<PageResponse[]>(queryKeys.pages.myList, (old) =>
        old
          ? old.map((p) =>
              p.id === page.id
                ? {
                    ...p,
                    attachments: [
                      ...(p.attachments ?? []).filter((a) => a.id !== created.id),
                      created,
                    ],
                  }
                : p,
            )
          : old,
      );

      void queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList });
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups.all });
      toast.success('Dosya yüklendi.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Dosya yüklenemedi.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (attachmentId: number) => pagesApi.deleteAttachment(page.id, attachmentId),
    onSuccess: (_res, attachmentId) => {
      attachmentSessionStore.recordRemoved(page.id, attachmentId);

      queryClient.setQueryData<PageResponse[]>(queryKeys.pages.myList, (old) =>
        old
          ? old.map((p) =>
              p.id === page.id && p.attachments
                ? { ...p, attachments: p.attachments.filter((a) => a.id !== attachmentId) }
                : p,
            )
          : old,
      );

      void queryClient.invalidateQueries({ queryKey: queryKeys.pages.myList });
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups.all });
      setDeleteTarget(null);
      toast.success('Dosya silindi.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Dosya silinemedi.'));
    },
  });

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Aynı dosyanın tekrar seçilebilmesi için input sıfırlanır.
    e.target.value = '';
    if (!file) return;

    const sizeError = validateFileSize(file);
    if (sizeError) {
      setClientFileError(sizeError);
      toast.error(sizeError);
      return;
    }

    setClientFileError(null);
    uploadMutation.mutate(file);
  };

  return (
    <section
      aria-labelledby="attachments-heading"
      className="mt-8 rounded-sheet bg-sheet p-5 shadow-sheet sm:p-7"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <Paperclip className="size-4 text-graphite" />
          <h2 id="attachments-heading" className="text-lg">
            Dosya Ekleri
          </h2>
          {attachments.length > 0 && (
            <span className="text-sm text-graphite tabular-nums">({attachments.length})</span>
          )}
        </div>

        {isOwner && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              aria-label="Dosya seç"
              onChange={handleFileChange}
              disabled={uploadMutation.isPending}
            />
            <Button
              variant="secondary"
              size="sm"
              loading={uploadMutation.isPending}
              loadingText="Yükleniyor"
              leadingIcon={<Upload className="size-4" />}
              onClick={() => fileInputRef.current?.click()}
            >
              Dosya Ekle (max 10MB)
            </Button>
          </>
        )}
      </div>

      {clientFileError && (
        <div className="mt-4">
          <FormAlert message={clientFileError} />
        </div>
      )}

      <div className="mt-4">
        {attachments.length === 0 ? (
          <p className="py-3 text-[0.9375rem] text-graphite">
            {isOwner
              ? 'Bu nota henüz dosya eklenmedi. PDF, görsel veya çalışma dokümanı ekleyebilirsiniz.'
              : 'Bu nota eklenmiş dosya bulunmuyor.'}
          </p>
        ) : (
          <ul className="divide-y divide-rule">
            {attachments.map((att) => {
              const resolvedUrl = resolveAttachmentUrl(att.fileUrl);
              return (
                <li
                  key={att.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-control bg-sheet-sunk">
                      <AttachmentIcon mimeType={att.fileType} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-medium text-ink" title={att.fileName}>
                        {att.fileName}
                      </p>
                      <p className="text-sm text-graphite tabular-nums">
                        {formatFileSize(att.fileSize)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {resolvedUrl && (
                      <a
                        href={resolvedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-control bg-sheet px-3 text-sm font-medium text-quink shadow-sheet transition-colors hover:bg-quink-wash"
                      >
                        <ExternalLink className="size-3.5" />
                        Aç / İndir
                      </a>
                    )}
                    {isOwner && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`“${att.fileName}” dosyasını sil`}
                        title="Dosyayı sil"
                        onClick={() => setDeleteTarget(att)}
                        className="size-8 text-graphite hover:bg-danger-wash hover:text-danger"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Dosya silinsin mi?"
        description={
          deleteTarget
            ? `“${deleteTarget.fileName}” dosyası bu nottan kalıcı olarak kaldırılacak.`
            : undefined
        }
        confirmLabel="Dosyayı sil"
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
    </section>
  );
}
