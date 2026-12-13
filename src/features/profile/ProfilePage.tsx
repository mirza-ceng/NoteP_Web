import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ChevronDown, KeyRound, LogOut, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '@/api/authApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { FormAlert } from '@/components/FormAlert';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button, ConfirmDialog, EmptyState, Input } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/utils/cn';
import {
  LIMITS,
  collectErrors,
  hasErrors,
  validatePassword,
  validatePasswordMatch,
} from '@/utils/validators';

type PasswordField = 'password' | 'confirm';

function getInitials(name: string, surName: string): string {
  const full = `${name} ${surName}`.trim();
  return (
    full
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toLocaleUpperCase('tr-TR'))
      .join('') || '?'
  );
}

export function ProfilePage() {
  const { user, logout } = useAuth();
  const [passwordSectionOpen, setPasswordSectionOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Partial<Record<PasswordField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const resetPasswordForm = () => {
    setPassword('');
    setConfirm('');
    setErrors({});
    setFormError(null);
  };

  const updateMutation = useMutation({
    mutationFn: (newPassword: string) => authApi.updatePassword({ password: newPassword }),
    onSuccess: (res) => {
      resetPasswordForm();
      setPasswordSectionOpen(false);
      toast.success(res?.message?.trim() ? 'Şifreniz güncellendi.' : 'Şifreniz güncellendi.');
    },
    onError: (error) => {
      if (isApiError(error)) {
        if (error.isForbidden) toast.error(error.message);
        if (error.validationErrors.password) {
          setErrors({ password: error.validationErrors.password });
          return;
        }
      }
      setFormError(getErrorMessage(error, 'Şifre güncellenemedi.'));
    },
  });

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (updateMutation.isPending) return;

    const nextErrors = collectErrors<PasswordField>({
      password: validatePassword(password, { withMax: true }),
      confirm: validatePasswordMatch(password, confirm),
    });
    setErrors(nextErrors);
    setFormError(null);
    if (hasErrors(nextErrors)) return;

    updateMutation.mutate(password);
  };

  const hasProfileData = Boolean(
    user && (user.name?.trim() || user.surName?.trim() || user.eMail?.trim()),
  );

  return (
    <PageContainer title="Profil" className="max-w-3xl">
      <div className="space-y-6">
        {/* Hesap bilgileri */}
        <section
          aria-labelledby="profile-info-heading"
          className="rounded-sheet bg-sheet p-5 shadow-sheet sm:p-8"
        >
          {!hasProfileData || !user ? (
            <EmptyState
              icon={<UserRound />}
              title="Profil bilgisi bulunamadı"
              description="Hesap bilgileriniz şu anda görüntülenemiyor."
              className="py-8"
            />
          ) : (
            <>
              <div className="flex items-center gap-4 border-b border-rule pb-6">
                <span
                  aria-hidden
                  className="grid size-14 shrink-0 place-items-center rounded-full bg-ink font-serif text-xl font-semibold text-sheet"
                >
                  {getInitials(user.name, user.surName)}
                </span>
                <div className="min-w-0">
                  <h2 id="profile-info-heading" className="truncate text-xl">
                    {`${user.name} ${user.surName}`.trim()}
                  </h2>
                  <p className="mt-0.5 truncate text-[0.9375rem] text-graphite">{user.eMail}</p>
                </div>
              </div>

              <dl className="mt-6 grid gap-5 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-graphite">İsim</dt>
                  <dd className="mt-1 text-base font-medium text-ink">{user.name || '—'}</dd>
                </div>
                <div>
                  <dt className="text-sm text-graphite">Soyisim</dt>
                  <dd className="mt-1 text-base font-medium text-ink">{user.surName || '—'}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-sm text-graphite">Email</dt>
                  <dd className="mt-1 break-all text-base font-medium text-ink">
                    {user.eMail || '—'}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </section>

        {/* Açılır / kapanır Şifre Değiştir bölümü */}
        <section
          aria-labelledby="password-section-heading"
          className="rounded-sheet bg-sheet shadow-sheet"
        >
          <button
            type="button"
            aria-expanded={passwordSectionOpen}
            aria-controls="password-change-panel"
            disabled={updateMutation.isPending}
            onClick={() => {
              if (passwordSectionOpen) resetPasswordForm();
              setPasswordSectionOpen((prev) => !prev);
            }}
            className="flex w-full items-center justify-between gap-4 rounded-sheet p-5 text-left transition-colors hover:bg-sheet-sunk/40 sm:px-8 sm:py-6"
          >
            <div className="flex items-center gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-control bg-sheet-sunk text-ink">
                <KeyRound className="size-5" />
              </span>
              <div>
                <h2 id="password-section-heading" className="text-lg">
                  Şifre Değiştir
                </h2>
                <p className="mt-0.5 text-sm text-graphite">
                  Hesap giriş şifrenizi yeni bir şifreyle güncelleyin.
                </p>
              </div>
            </div>
            <ChevronDown
              className={cn(
                'size-5 shrink-0 text-graphite transition-transform duration-150',
                passwordSectionOpen && 'rotate-180',
              )}
            />
          </button>

          {passwordSectionOpen && (
            <form
              id="password-change-panel"
              noValidate
              onSubmit={handlePasswordSubmit}
              className="space-y-5 border-t border-rule px-5 pt-5 pb-6 sm:px-8 sm:pt-6 sm:pb-8"
            >
              <FormAlert message={formError} />

              <Input
                label="Yeni Şifre"
                type="password"
                name="new-password"
                autoComplete="new-password"
                autoFocus
                maxLength={LIMITS.passwordMax + 10}
                hint={errors.password ? undefined : 'En az 6, en fazla 100 karakter'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                error={errors.password}
                disabled={updateMutation.isPending}
              />

              <Input
                label="Yeni Şifre Tekrar"
                type="password"
                name="confirm-new-password"
                autoComplete="new-password"
                maxLength={LIMITS.passwordMax + 10}
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  if (errors.confirm) setErrors((prev) => ({ ...prev, confirm: undefined }));
                }}
                error={errors.confirm}
                disabled={updateMutation.isPending}
              />

              <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
                <Button
                  variant="secondary"
                  disabled={updateMutation.isPending}
                  onClick={() => {
                    resetPasswordForm();
                    setPasswordSectionOpen(false);
                  }}
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  loading={updateMutation.isPending}
                  loadingText="Güncelleniyor"
                >
                  Şifreyi Güncelle
                </Button>
              </div>
            </form>
          )}
        </section>

        {/* Oturumu kapat */}
        <section
          aria-labelledby="session-section-heading"
          className="flex flex-col gap-4 rounded-sheet bg-sheet p-5 shadow-sheet sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-6"
        >
          <div>
            <h2 id="session-section-heading" className="text-lg">
              Oturum
            </h2>
            <p className="mt-0.5 text-sm text-graphite">
              Bu tarayıcıdaki aktif NoteP oturumunuzu güvenli şekilde sonlandırın.
            </p>
          </div>
          <Button
            variant="danger"
            leadingIcon={<LogOut className="size-4" />}
            onClick={() => setConfirmLogoutOpen(true)}
          >
            Çıkış Yap
          </Button>
        </section>
      </div>

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Çıkış yapılsın mı?"
        description="Tekrar girmek için e-posta ve şifreniz gerekecek."
        confirmLabel="Çıkış Yap"
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          logout();
        }}
        onCancel={() => setConfirmLogoutOpen(false)}
      />
    </PageContainer>
  );
}
