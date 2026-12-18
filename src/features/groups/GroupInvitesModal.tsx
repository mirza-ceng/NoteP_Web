import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2, QrCode, Trash2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { FormAlert } from '@/components/FormAlert';
import { Badge, Button, EmptyState, ErrorState, Input, Modal, Skeleton } from '@/components/ui';
import type { GroupInviteResponse, InviteDefaultRole } from '@/types/api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/formatters';
import {
  collectErrors,
  hasErrors,
  validateInviteExpiresInMinutes,
  validateInviteMaxUses,
} from '@/utils/validators';
import { buildInviteUrl, GROUP_ROLE_LABELS } from './groupRoles';

type GroupInvitesModalProps = {
  open: boolean;
  groupId: number;
  groupName: string;
  canManage: boolean;
  onClose: () => void;
};

type Field = 'expiresInMinutes' | 'maxUses';

const DURATION_PRESETS = [
  { label: '1 saat', minutes: '60' },
  { label: '24 saat', minutes: '1440' },
  { label: '7 gün', minutes: '10080' },
] as const;

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback aşağıda.
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function GroupInvitesModal({
  open,
  groupId,
  groupName,
  canManage,
  onClose,
}: GroupInvitesModalProps) {
  const queryClient = useQueryClient();
  const [defaultRole, setDefaultRole] = useState<InviteDefaultRole>('MEMBER');
  const [expiresInMinutes, setExpiresInMinutes] = useState('1440');
  const [maxUses, setMaxUses] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [previewInvite, setPreviewInvite] = useState<GroupInviteResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) {
      setDefaultRole('MEMBER');
      setExpiresInMinutes('1440');
      setMaxUses('');
      setErrors({});
      setFormError(null);
      setPreviewInvite(null);
      setCopiedKey(null);
      setRevokingId(null);
    }
  }, [open]);

  const invitesQuery = useQuery({
    queryKey: queryKeys.groups.invites(groupId),
    queryFn: ({ signal }) => groupsApi.getInvites(groupId, signal),
    enabled: open && canManage,
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const trimmedExp = expiresInMinutes.trim();
      const trimmedMax = maxUses.trim();
      return groupsApi.createInvite(groupId, {
        defaultRole,
        ...(trimmedExp ? { expiresInMinutes: Number(trimmedExp) } : {}),
        ...(trimmedMax ? { maxUses: Number(trimmedMax) } : { maxUses: null }),
      });
    },
    onSuccess: (created) => {
      setPreviewInvite(created);
      setFormError(null);
      if (canManage) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.groups.invites(groupId) });
      }
      toast.success('Davet kodu oluşturuldu.');
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) toast.error(error.message);
        const fieldErrors: Partial<Record<Field, string>> = {};
        if (error.validationErrors.expiresInMinutes) {
          fieldErrors.expiresInMinutes = error.validationErrors.expiresInMinutes;
        }
        if (error.validationErrors.maxUses) {
          fieldErrors.maxUses = error.validationErrors.maxUses;
        }
        if (hasErrors(fieldErrors)) {
          setErrors(fieldErrors);
          return;
        }
      }
      setFormError(getErrorMessage(error, 'Davet kodu oluşturulamadı.'));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (inviteId: number) => groupsApi.revokeInvite(groupId, inviteId),
    onMutate: (inviteId) => {
      setRevokingId(inviteId);
    },
    onSuccess: (_res, inviteId) => {
      if (previewInvite?.id === inviteId) {
        setPreviewInvite(null);
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups.invites(groupId) });
      toast.success('Davet iptal edildi.');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Davet iptal edilemedi.'));
    },
    onSettled: () => {
      setRevokingId(null);
    },
  });

  const handleCopy = async (key: string, value: string, successLabel: string) => {
    const ok = await copyText(value);
    if (ok) {
      setCopiedKey(key);
      toast.success(successLabel);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } else {
      toast.error('Kopyalanamadı.');
    }
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending) return;

    const nextErrors = collectErrors<Field>({
      expiresInMinutes: validateInviteExpiresInMinutes(expiresInMinutes),
      maxUses: validateInviteMaxUses(maxUses),
    });
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) return;

    createMutation.mutate();
  };

  const invites = invitesQuery.data ?? [];

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!createMutation.isPending && !revokeMutation.isPending) onClose();
      }}
      title="QR & Davet Kodu"
      description={`“${groupName}” grubuna süreli davet kodu ve QR oluşturun.`}
      size="lg"
      dismissible={!createMutation.isPending && !revokeMutation.isPending}
      footer={
        <Button
          variant="secondary"
          onClick={onClose}
          disabled={createMutation.isPending || revokeMutation.isPending}
        >
          Kapat
        </Button>
      }
    >
      <div className="space-y-6 py-1">
        {/* Yeni Davet Oluşturma Formu */}
        <form onSubmit={handleCreate} noValidate className="space-y-4 rounded-control bg-sheet-sunk/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-medium text-ink">Yeni Davet Oluştur</h3>
          </div>

          <FormAlert message={formError} />

          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Katılımcı rolü</span>
            <div className="grid grid-cols-2 gap-2">
              {(['MEMBER', 'VIEWER'] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  disabled={createMutation.isPending}
                  onClick={() => setDefaultRole(role)}
                  className={cn(
                    'rounded-control px-3 py-2 text-left text-sm transition-colors',
                    defaultRole === role
                      ? 'bg-quink-wash text-quink-deep shadow-[inset_0_0_0_2px_var(--color-quink)]'
                      : 'bg-sheet text-graphite shadow-[inset_0_0_0_1px_var(--color-rule)] hover:text-ink',
                  )}
                >
                  <span className="block font-medium">{GROUP_ROLE_LABELS[role]}</span>
                  <span className="block text-xs opacity-80">
                    {role === 'MEMBER' ? 'Not paylaşabilir ve davet üretebilir' : 'Yalnızca notları görüntüler ve kopyalar'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Input
                label="Geçerlilik süresi (dakika)"
                name="invite-expires-minutes"
                type="number"
                min={1}
                max={43200}
                value={expiresInMinutes}
                onChange={(e) => {
                  setExpiresInMinutes(e.target.value);
                  if (errors.expiresInMinutes) {
                    setErrors((prev) => ({ ...prev, expiresInMinutes: undefined }));
                  }
                }}
                error={errors.expiresInMinutes}
                disabled={createMutation.isPending}
              />
              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.minutes}
                    type="button"
                    disabled={createMutation.isPending}
                    onClick={() => {
                      setExpiresInMinutes(preset.minutes);
                      setErrors((prev) => ({ ...prev, expiresInMinutes: undefined }));
                    }}
                    className={cn(
                      'rounded-chip px-2.5 py-0.5 text-xs font-medium transition-colors',
                      expiresInMinutes === preset.minutes
                        ? 'bg-quink text-sheet'
                        : 'bg-sheet text-graphite shadow-[inset_0_0_0_1px_var(--color-rule)] hover:text-ink',
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Kullanım limiti (opsiyonel)"
              name="invite-max-uses"
              type="number"
              min={1}
              placeholder="Sınırsız"
              hint="Boş bırakırsanız süre dolana kadar sınırsız kullanılır."
              value={maxUses}
              onChange={(e) => {
                setMaxUses(e.target.value);
                if (errors.maxUses) {
                  setErrors((prev) => ({ ...prev, maxUses: undefined }));
                }
              }}
              error={errors.maxUses}
              disabled={createMutation.isPending}
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              leadingIcon={<QrCode className="size-4" />}
              loading={createMutation.isPending}
              loadingText="Oluşturuluyor"
            >
              Davet Kodu Üret
            </Button>
          </div>
        </form>

        {/* Seçili / Yeni Üretilen QR Önizleme */}
        {previewInvite && (
          <div className="rounded-control bg-sheet p-4 shadow-[inset_0_0_0_1px_var(--color-rule-strong)]">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <div className="shrink-0 rounded-control bg-white p-3 shadow-[inset_0_0_0_1px_var(--color-rule)]">
                <QRCodeSVG
                  value={buildInviteUrl(previewInvite.token)}
                  size={148}
                  level="M"
                  aria-label="Grup davet QR kodu"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <Badge tone="quink">{GROUP_ROLE_LABELS[previewInvite.defaultRole]}</Badge>
                  <span className="text-xs text-graphite">
                    Bitiş: {formatDateTime(previewInvite.expiresAt) || previewInvite.expiresAt}
                  </span>
                  <span className="text-xs text-graphite tabular-nums">
                    Kullanım: {previewInvite.usedCount} / {previewInvite.maxUses ?? '∞'}
                  </span>
                </div>

                <div className="rounded-control bg-sheet-sunk px-3 py-2 font-mono text-xs break-all text-ink">
                  {previewInvite.token}
                </div>

                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    leadingIcon={
                      copiedKey === `token-${previewInvite.id}` ? (
                        <Check className="size-3.5 text-success" />
                      ) : (
                        <Copy className="size-3.5" />
                      )
                    }
                    onClick={() =>
                      void handleCopy(
                        `token-${previewInvite.id}`,
                        previewInvite.token,
                        'Davet kodu kopyalandı.',
                      )
                    }
                  >
                    Kodu Kopyala
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    leadingIcon={
                      copiedKey === `url-${previewInvite.id}` ? (
                        <Check className="size-3.5 text-success" />
                      ) : (
                        <Link2 className="size-3.5" />
                      )
                    }
                    onClick={() =>
                      void handleCopy(
                        `url-${previewInvite.id}`,
                        buildInviteUrl(previewInvite.token),
                        'Davet bağlantısı kopyalandı.',
                      )
                    }
                  >
                    Bağlantıyı Kopyala
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Aktif Davetler Listesi (Yalnızca OWNER / ADMIN) */}
        {canManage && (
          <section aria-labelledby="active-invites-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="active-invites-heading" className="text-base font-medium text-ink">
                Aktif Davetler
              </h3>
              {invitesQuery.isSuccess && (
                <span className="text-xs text-graphite tabular-nums">{invites.length} aktif</span>
              )}
            </div>

            {invitesQuery.isLoading ? (
              <div aria-busy="true" className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : invitesQuery.isError ? (
              <ErrorState
                title="Aktif davetler yüklenemedi"
                description={getErrorMessage(invitesQuery.error)}
                onRetry={() => void invitesQuery.refetch()}
                retrying={invitesQuery.isFetching}
                className="py-5"
              />
            ) : invites.length === 0 ? (
              <div className="rounded-control bg-sheet-sunk/50">
                <EmptyState
                  title="Aktif davet bulunmuyor"
                  description="Yukarıdaki formdan süreli davet kodu ve QR oluşturabilirsiniz."
                  className="py-6"
                />
              </div>
            ) : (
              <ul className="divide-y divide-rule rounded-control bg-sheet shadow-[inset_0_0_0_1px_var(--color-rule)]">
                {invites.map((invite) => {
                  const isRevoking = revokingId === invite.id && revokeMutation.isPending;
                  return (
                    <li
                      key={invite.id}
                      className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="neutral">{GROUP_ROLE_LABELS[invite.defaultRole]}</Badge>
                          <span className="font-mono text-xs text-ink">
                            {invite.token.slice(0, 12)}…
                          </span>
                          <span className="text-xs text-graphite tabular-nums">
                            {invite.usedCount} / {invite.maxUses ?? '∞'} kullanım
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-graphite">
                          Oluşturan: {invite.createdByName} · Bitiş:{' '}
                          {formatDateTime(invite.expiresAt) || invite.expiresAt}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          leadingIcon={<QrCode className="size-3.5" />}
                          onClick={() => setPreviewInvite(invite)}
                        >
                          QR
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          leadingIcon={
                            copiedKey === `list-${invite.id}` ? (
                              <Check className="size-3.5 text-success" />
                            ) : (
                              <Copy className="size-3.5" />
                            )
                          }
                          onClick={() =>
                            void handleCopy(
                              `list-${invite.id}`,
                              invite.token,
                              'Davet kodu kopyalandı.',
                            )
                          }
                        >
                          Kopyala
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          loading={isRevoking}
                          disabled={revokeMutation.isPending && !isRevoking}
                          leadingIcon={<Trash2 className="size-3.5" />}
                          onClick={() => {
                            if (!revokeMutation.isPending) revokeMutation.mutate(invite.id);
                          }}
                          className="text-danger hover:bg-danger-wash hover:text-danger"
                        >
                          İptal Et
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
