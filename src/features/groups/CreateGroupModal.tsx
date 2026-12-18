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

type CreateGroupModalProps = {
  open: boolean;
  onClose: () => void;
};

type Field = 'name' | 'password';

export function CreateGroupModal({ open, onClose }: CreateGroupModalProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setName('');
      setPassword('');
      setErrors({});
      setFormError(null);
    }
  }, [open]);

  const createMutation = useMutation({
    mutationFn: groupsApi.createGroup,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.groups.all,
        refetchType: 'all',
      });
      toast.success('Grup oluşturuldu.');
      onClose();
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) toast.error(error.message);
        const fieldErrors: Partial<Record<Field, string>> = {};
        if (error.validationErrors.name) fieldErrors.name = error.validationErrors.name;
        if (error.validationErrors.password) fieldErrors.password = error.validationErrors.password;
        if (hasErrors(fieldErrors)) {
          setErrors(fieldErrors);
          return;
        }
      }
      setFormError(getErrorMessage(error, 'Grup oluşturulamadı.'));
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending) return;

    const nextErrors = collectErrors<Field>({
      name: validateGroupName(name),
      password: validateGroupPassword(password),
    });
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) return;

    createMutation.mutate({
      name: name.trim(),
      password,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!createMutation.isPending) onClose();
      }}
      title="Grup Oluştur"
      description="Yeni bir çalışma grubu kurun ve şifreyi ekip arkadaşlarınızla paylaşın."
      size="sm"
      dismissible={!createMutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={createMutation.isPending}>
            Vazgeç
          </Button>
          <Button
            type="submit"
            form="create-group-form"
            loading={createMutation.isPending}
            loadingText="Oluşturuluyor"
          >
            Grup Oluştur
          </Button>
        </>
      }
    >
      <form id="create-group-form" noValidate onSubmit={handleSubmit} className="space-y-4 py-1">
        <FormAlert message={formError} />

        <Input
          label="Grup adı"
          name="group-name"
          autoFocus
          placeholder="Örn. Fizik 101 Çalışma Grubu"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          error={errors.name}
          disabled={createMutation.isPending}
        />

        <Input
          label="Grup şifresi"
          type="password"
          name="group-password"
          autoComplete="new-password"
          hint={errors.password ? undefined : 'Diğer üyeler bu şifreyle katılacak'}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
          }}
          error={errors.password}
          disabled={createMutation.isPending}
        />
      </form>
    </Modal>
  );
}
