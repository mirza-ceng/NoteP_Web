import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { groupsApi } from '@/api/groupsApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { FormAlert } from '@/components/FormAlert';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button, Input } from '@/components/ui';
import { extractInviteToken, validateInviteToken } from '@/utils/validators';

export function JoinByInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const initialToken = searchParams.get('token') ?? '';
  const [inviteRaw, setInviteRaw] = useState(initialToken);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const joinMutation = useMutation({
    mutationFn: groupsApi.joinByInvite,
    onSuccess: async (group) => {
      queryClient.setQueryData(queryKeys.groups.detail(group.id), group);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.groups.myGroups,
        refetchType: 'all',
      });
      toast.success(`“${group.name}” grubuna katıldınız.`);
      navigate(`/groups/${group.id}`, { replace: true });
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) toast.error(error.message);
        if (error.validationErrors.token) {
          setFieldError(error.validationErrors.token);
          return;
        }
      }
      setFormError(getErrorMessage(error, 'Davet koduyla gruba katılınamadı.'));
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (joinMutation.isPending) return;

    const err = validateInviteToken(inviteRaw);
    setFieldError(err ?? undefined);
    setFormError(null);
    if (err) return;

    joinMutation.mutate({ token: extractInviteToken(inviteRaw) });
  };

  return (
    <PageContainer
      title="Davet ile Gruba Katıl"
      description="QR kod veya davet bağlantısından gelen kod ile çalışma grubuna katılın."
      className="max-w-2xl"
    >
      <div className="mb-5">
        <Link
          to="/groups"
          className="inline-flex h-9 items-center gap-2 rounded-control px-2.5 text-[0.9375rem] font-medium text-graphite hover:bg-sheet-sunk hover:text-ink"
        >
          <ArrowLeft className="size-4" />
          Gruplara dön
        </Link>
      </div>

      <section className="rounded-sheet bg-sheet p-6 shadow-sheet sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-control bg-quink-wash text-quink"
          >
            <QrCode className="size-5" />
          </span>
          <div>
            <h2 className="text-lg">Davet Kodu</h2>
            <p className="text-sm text-graphite">
              {initialToken
                ? 'Bağlantıdaki davet kodu otomatik dolduruldu. Onaylayıp katılabilirsiniz.'
                : 'Size gönderilen davet kodunu veya bağlantıyı aşağıya yapıştırın.'}
            </p>
          </div>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <FormAlert message={formError} />

          <Input
            label="Davet kodu veya bağlantısı"
            name="deep-link-invite-token"
            value={inviteRaw}
            onChange={(e) => {
              setInviteRaw(e.target.value);
              if (fieldError) setFieldError(undefined);
              if (formError) setFormError(null);
            }}
            placeholder="Davet kodunu yapıştırın"
            error={fieldError}
            disabled={joinMutation.isPending}
          />

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={joinMutation.isPending}
              onClick={() => navigate('/groups')}
            >
              Vazgeç
            </Button>
            <Button
              type="submit"
              loading={joinMutation.isPending}
              loadingText="Katılınıyor"
            >
              Gruba Katıl
            </Button>
          </div>
        </form>
      </section>
    </PageContainer>
  );
}
