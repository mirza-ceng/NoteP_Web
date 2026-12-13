import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { FormAlert } from '@/components/FormAlert';
import { Button, Input, Modal } from '@/components/ui';
import {
  collectErrors,
  hasErrors,
  validateGroupName,
  validateGroupPassword,
} from '@/utils/validators';

type JoinGroupModalProps = {
  open: boolean;
  onClose: () => void;
};

type Field = 'groupName' | 'password';

export function JoinGroupModal({ open, onClose }: JoinGroupModalProps) {
  const queryClient = useQueryClient();
  const [groupName, setGroupName] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setGroupName('');
      setPassword('');
      setErrors({});
      setFormError(null);
    }
  }, [open]);

  const joinMutation = useMutation({
    mutationFn: groupsApi.joinGroup,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups.myGroups });
      toast.success('Gruba katıldınız.');
      onClose();
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) toast.error(error.message);
        const fieldErrors: Partial<Record<Field, string>> = {};
        if (error.validationErrors.groupName) {
          fieldErrors.groupName = error.validationErrors.groupName;
        }
        if (error.validationErrors.password) {
          fieldErrors.password = error.validationErrors.password;
        }
        if (hasErrors(fieldErrors)) {
          setErrors(fieldErrors);
          return;
        }
      }
      setFormError(getErrorMessage(error, 'Gruba katılınamadı.'));
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (joinMutation.isPending) return;

    const nextErrors = collectErrors<Field>({
      groupName: validateGroupName(groupName),
      password: validateGroupPassword(password),
    });
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) return;

    joinMutation.mutate({
      groupName: groupName.trim(),
      password,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!joinMutation.isPending) onClose();
      }}
      title="Gruba Katıl"
      description="Katılmak istediğiniz grubun tam adını ve grup şifresini girin."
      size="sm"
      dismissible={!joinMutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={joinMutation.isPending}>
            Vazgeç
          </Button>
          <Button
            type="submit"
            form="join-group-form"
            loading={joinMutation.isPending}
            loadingText="Katılınıyor"
          >
            Gruba Katıl
          </Button>
        </>
      }
    >
      <form id="join-group-form" noValidate onSubmit={handleSubmit} className="space-y-4 py-1">
        <FormAlert message={formError} />

        <Input
          label="Grup adı"
          name="join-group-name"
          autoFocus
          placeholder="Örn. Fizik 101 Çalışma Grubu"
          value={groupName}
          onChange={(e) => {
            setGroupName(e.target.value);
            if (errors.groupName) setErrors((prev) => ({ ...prev, groupName: undefined }));
          }}
          error={errors.groupName}
          disabled={joinMutation.isPending}
        />

        <Input
          label="Grup şifresi"
          type="password"
          name="join-group-password"
          autoComplete="off"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
          }}
          error={errors.password}
          disabled={joinMutation.isPending}
        />
      </form>
    </Modal>
  );
}
