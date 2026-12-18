import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { FormAlert } from '@/components/FormAlert';
import { Button, Input, Modal } from '@/components/ui';
import { cn } from '@/utils/cn';
import {
  collectErrors,
  extractInviteToken,
  hasErrors,
  validateGroupName,
  validateGroupPassword,
  validateInviteToken,
} from '@/utils/validators';

type JoinTab = 'password' | 'invite';

type JoinGroupModalProps = {
  open: boolean;
  onClose: () => void;
  initialTab?: JoinTab;
};

type PasswordField = 'groupName' | 'password';

export function JoinGroupModal({ open, onClose, initialTab = 'password' }: JoinGroupModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<JoinTab>(initialTab);

  // Şifre ile katılım durumu
  const [groupName, setGroupName] = useState('');
  const [password, setPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<Partial<Record<PasswordField, string>>>({});
  const [passwordFormError, setPasswordFormError] = useState<string | null>(null);

  // Davet kodu / link ile katılım durumu
  const [inviteRaw, setInviteRaw] = useState('');
  const [inviteError, setInviteError] = useState<string | undefined>(undefined);
  const [inviteFormError, setInviteFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setTab(initialTab);
      setGroupName('');
      setPassword('');
      setPasswordErrors({});
      setPasswordFormError(null);
      setInviteRaw('');
      setInviteError(undefined);
      setInviteFormError(null);
    }
  }, [open, initialTab]);

  const joinByPasswordMutation = useMutation({
    mutationFn: groupsApi.joinGroup,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.groups.all,
        refetchType: 'all',
      });
      toast.success('Gruba katıldınız.');
      onClose();
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) toast.error(error.message);
        const fieldErrors: Partial<Record<PasswordField, string>> = {};
        if (error.validationErrors.groupName) {
          fieldErrors.groupName = error.validationErrors.groupName;
        }
        if (error.validationErrors.password) {
          fieldErrors.password = error.validationErrors.password;
        }
        if (hasErrors(fieldErrors)) {
          setPasswordErrors(fieldErrors);
          return;
        }
      }
      setPasswordFormError(getErrorMessage(error, 'Gruba katılınamadı.'));
    },
  });

  const joinByInviteMutation = useMutation({
    mutationFn: groupsApi.joinByInvite,
    onSuccess: async (group) => {
      queryClient.setQueryData(queryKeys.groups.detail(group.id), group);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.groups.myGroups,
        refetchType: 'all',
      });
      toast.success(`“${group.name}” grubuna katıldınız.`);
      onClose();
      navigate(`/groups/${group.id}`);
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) toast.error(error.message);
        if (error.validationErrors.token) {
          setInviteError(error.validationErrors.token);
          return;
        }
      }
      setInviteFormError(getErrorMessage(error, 'Davet koduyla gruba katılınamadı.'));
    },
  });

  const isPending = joinByPasswordMutation.isPending || joinByInviteMutation.isPending;

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isPending) return;

    const nextErrors = collectErrors<PasswordField>({
      groupName: validateGroupName(groupName),
      password: validateGroupPassword(password),
    });
    setPasswordErrors(nextErrors);
    setPasswordFormError(null);
    if (hasErrors(nextErrors)) return;

    joinByPasswordMutation.mutate({
      groupName: groupName.trim(),
      password,
    });
  };

  const handleInviteSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isPending) return;

    const err = validateInviteToken(inviteRaw);
    setInviteError(err ?? undefined);
    setInviteFormError(null);
    if (err) return;

    joinByInviteMutation.mutate({
      token: extractInviteToken(inviteRaw),
    });
  };

  const formId = tab === 'password' ? 'join-group-password-form' : 'join-group-invite-form';

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!isPending) onClose();
      }}
      title="Gruba Katıl"
      description={
        tab === 'password'
          ? 'Katılmak istediğiniz grubun tam adını ve grup şifresini girin.'
          : 'Paylaşılan davet kodunu veya QR bağlantısını yapıştırın.'
      }
      size="sm"
      dismissible={!isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Vazgeç
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={isPending}
            loadingText="Katılınıyor"
          >
            Gruba Katıl
          </Button>
        </>
      }
    >
      <div className="space-y-4 py-1">
        <div
          role="tablist"
          aria-label="Katılım yöntemi"
          className="grid grid-cols-2 gap-1 rounded-control bg-sheet-sunk p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'password'}
            disabled={isPending}
            onClick={() => {
              setTab('password');
              setInviteFormError(null);
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[7px] px-3 py-2 text-sm font-medium transition-colors',
              tab === 'password'
                ? 'bg-sheet text-ink shadow-sheet'
                : 'text-graphite hover:text-ink',
            )}
          >
            <KeyRound className="size-3.5" />
            Grup Adı & Şifre
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'invite'}
            disabled={isPending}
            onClick={() => {
              setTab('invite');
              setPasswordFormError(null);
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[7px] px-3 py-2 text-sm font-medium transition-colors',
              tab === 'invite'
                ? 'bg-sheet text-ink shadow-sheet'
                : 'text-graphite hover:text-ink',
            )}
          >
            <QrCode className="size-3.5" />
            Davet Kodu / Link
          </button>
        </div>

        {tab === 'password' ? (
          <form
            id="join-group-password-form"
            noValidate
            onSubmit={handlePasswordSubmit}
            className="space-y-4"
          >
            <FormAlert message={passwordFormError} />

            <Input
              label="Grup adı"
              name="join-group-name"
              autoFocus
              placeholder="Örn. Fizik 101 Çalışma Grubu"
              value={groupName}
              onChange={(e) => {
                setGroupName(e.target.value);
                if (passwordErrors.groupName) {
                  setPasswordErrors((prev) => ({ ...prev, groupName: undefined }));
                }
              }}
              error={passwordErrors.groupName}
              disabled={isPending}
            />

            <Input
              label="Grup şifresi"
              type="password"
              name="join-group-password"
              autoComplete="off"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordErrors.password) {
                  setPasswordErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              error={passwordErrors.password}
              disabled={isPending}
            />
          </form>
        ) : (
          <form
            id="join-group-invite-form"
            noValidate
            onSubmit={handleInviteSubmit}
            className="space-y-4"
          >
            <FormAlert message={inviteFormError} />

            <Input
              label="Davet kodu veya bağlantısı"
              name="join-group-invite-token"
              autoFocus
              placeholder="Davet token'ı veya https://.../groups/join?token=..."
              hint="Tam davet bağlantısını yapıştırırsanız kod otomatik ayrıştırılır."
              value={inviteRaw}
              onChange={(e) => {
                setInviteRaw(e.target.value);
                if (inviteError) setInviteError(undefined);
                if (inviteFormError) setInviteFormError(null);
              }}
              error={inviteError}
              disabled={isPending}
            />
          </form>
        )}
      </div>
    </Modal>
  );
}
