import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mail, QrCode } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { FormAlert } from '@/components/FormAlert';
import { getErrorMessage } from '@/api/httpClient';
import { collectErrors, hasErrors, validateEmail, validatePassword } from '@/utils/validators';
import { useAuth } from './AuthContext';
import { AuthShell } from './AuthShell';
import type { LocationState } from './RouteGuards';

type Field = 'email' | 'password';

export function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const locationState = location.state as LocationState;
  const initialEmail = locationState?.email ?? '';
  const from = locationState?.from;
  const isGroupInviteRedirect = Boolean(from?.startsWith('/groups/join'));

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [slowWakeHint, setSlowWakeHint] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  useEffect(() => {
    if (!submitting) {
      setSlowWakeHint(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowWakeHint(true), 4000);
    return () => window.clearTimeout(timer);
  }, [submitting]);

  const handlePasswordKeyEvent = (e: KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const next = collectErrors<Field>({
      email: validateEmail(email),
      password: validatePassword(password),
    });
    setErrors(next);
    setFormError(null);
    if (hasErrors(next)) return;

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      // Başarıda GuestRoute kullanıcıyı geldiği sayfaya veya /notes'a yönlendirir.
    } catch (error) {
      setFormError(getErrorMessage(error, 'Giriş yapılamadı.'));
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Giriş yap"
      intro={
        <>
          Hesabın yok mu?{' '}
          <Link
            to="/register"
            state={from ? ({ from } satisfies LocationState) : undefined}
            className="font-medium text-quink underline-offset-4 hover:underline"
          >
            Kayıt ol
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-5">
        {isGroupInviteRedirect && (
          <div className="flex items-start gap-2.5 rounded-control bg-quink-wash px-3.5 py-2.5 text-sm text-quink-deep">
            <QrCode className="mt-0.5 size-4 shrink-0" />
            <span>Giriş yaptıktan sonra grup davetine yönlendirileceksiniz.</span>
          </div>
        )}
        <FormAlert message={formError} />
        <Input
          label="E-posta"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoFocus={!initialEmail}
          leadingIcon={<Mail />}
          placeholder="ornek@universite.edu.tr"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            if (formError) setFormError(null);
          }}
          error={errors.email}
        />
        <Input
          label="Şifre"
          type="password"
          name="password"
          autoComplete="current-password"
          autoFocus={!!initialEmail}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            if (formError) setFormError(null);
          }}
          onKeyUp={handlePasswordKeyEvent}
          onKeyDown={handlePasswordKeyEvent}
          hint={!errors.password && capsLockOn ? 'Caps Lock açık.' : undefined}
          error={errors.password}
        />
        <div className="space-y-2.5">
          <Button type="submit" size="lg" fullWidth loading={submitting} loadingText="Giriş yapılıyor">
            Giriş yap
          </Button>
          {slowWakeHint && (
            <p role="status" className="text-center text-xs text-graphite">
              Sunucu uyanıyor, ilk giriş 20–30 saniye sürebilir…
            </p>
          )}
        </div>
      </form>
    </AuthShell>
  );
}
