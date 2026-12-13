import { useEffect, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { FormAlert } from '@/components/FormAlert';
import { Button, Input, Modal } from '@/components/ui';
import {
  LIMITS,
  collectErrors,
  hasErrors,
  validateGroupPasswordUpdate,
  validatePasswordMatch,
} from '@/utils/validators';

type UpdateGroupPasswordModalProps = {
  open: boolean;
  groupId: number;
  groupName: string;
  onClose: () => void;
};

type Field = 'password' | 'confirm';

export function UpdateGroupPasswordModal({
  open,
  groupId,
  groupName,
  onClose,
}: UpdateGroupPasswordModalProps) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setConfirm('');
      setErrors({});
      setFormError(null);
    }
  }, [open]);

  const updateMutation = useMutation({
    mutationFn: (newPassword: string) =>
      groupsApi.updateGroupPassword(groupId, { password: newPassword }),
    onSuccess: (res) => {
      toast.success(res?.message?.trim() || 'Grup şifresi başarıyla güncellendi.');
      onClose();
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) toast.error(error.message);
        if (error.validationErrors.password) {
          setErrors({ password: error.validationErrors.password });
          return;
        }
      }
      setFormError(getErrorMessage(error, 'Grup şifresi güncellenemedi.'));
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (updateMutation.isPending) return;

    const nextErrors = collectErrors<Field>({
      password: validateGroupPasswordUpdate(password),
      confirm: validatePasswordMatch(password, confirm),
    });
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) return;

    updateMutation.mutate(password);
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!updateMutation.isPending) onClose();
      }}
      title="Grup Şifresini Güncelle"
      description={`“${groupName}” grubu için yeni katılım şifresi belirleyin. Mevcut üyeler etkilenmez; yeni şifre yalnızca bundan sonra katılacaklar için geçerlidir.`}
      size="sm"
      dismissible={!updateMutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={updateMutation.isPending}>
            Vazgeç
          </Button>
          <Button
            type="submit"
            form="update-group-password-form"
            loading={updateMutation.isPending}
            loadingText="Güncelleniyor"
          >
            Şifreyi Güncelle
          </Button>
        </>
      }
    >
      <form
        id="update-group-password-form"
        noValidate
        onSubmit={handleSubmit}
        className="space-y-4 py-1"
      >
        <FormAlert message={formError} />

        <Input
          label="Yeni Grup Şifresi"
          type="password"
          name="new-group-password"
          autoComplete="new-password"
          autoFocus
          maxLength={LIMITS.groupPasswordMax + 10}
          hint={errors.password ? undefined : 'En az 4, en fazla 100 karakter'}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
          }}
          error={errors.password}
          disabled={updateMutation.isPending}
        />

        <Input
          label="Yeni Grup Şifresi Tekrar"
          type="password"
          name="confirm-group-password"
          autoComplete="new-password"
          maxLength={LIMITS.groupPasswordMax + 10}
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            if (errors.confirm) setErrors((prev) => ({ ...prev, confirm: undefined }));
          }}
          error={errors.confirm}
          disabled={updateMutation.isPending}
        />
      </form>
    </Modal>
  );
}
