import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input } from '@/components/ui';
import { FormAlert } from '@/components/FormAlert';
import { authApi } from '@/api/authApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import {
  LIMITS,
  collectErrors,
  hasErrors,
  validateEmail,
  validatePassword,
  validatePasswordMatch,
  validatePersonName,
} from '@/utils/validators';
import { AuthShell } from './AuthShell';
import type { LocationState } from './RouteGuards';

type Field = 'name' | 'surName' | 'email' | 'password' | 'confirm';

/** Backend validationErrors anahtarlarını form alanlarına eşler. */
const serverFieldMap: Record<string, Field> = {
  name: 'name',
  surName: 'surName',
  eMail: 'email',
  email: 'email',
  password: 'password',
};

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as LocationState)?.from;
  const isGroupInviteRedirect = Boolean(from?.startsWith('/groups/join'));
  const [values, setValues] = useState<Record<Field, string>>({
    name: '',
    surName: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (field: Field) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [field]: e.target.value }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const next = collectErrors<Field>({
      name: validatePersonName(values.name, 'Ad'),
      surName: validatePersonName(values.surName, 'Soyad'),
      email: validateEmail(values.email, { register: true }),
      password: validatePassword(values.password, { withMax: true }),
      confirm: validatePasswordMatch(values.password, values.confirm),
    });
    setErrors(next);
    setFormError(null);
    if (hasErrors(next)) return;

    setSubmitting(true);
    const email = values.email.trim();
    try {
      await authApi.register({
        name: values.name.trim(),
        surName: values.surName.trim(),
        eMail: email,
        password: values.password,
      });
      toast.success('Kayıt başarılı! Şimdi giriş yapabilirsiniz.');
      navigate('/login', {
        replace: true,
        state: { email, ...(from ? { from } : {}) } satisfies LocationState,
      });
    } catch (error) {
      const fieldErrors: Partial<Record<Field, string>> = {};
      if (isApiError(error)) {
        for (const [key, msg] of Object.entries(error.validationErrors)) {
          const field = serverFieldMap[key];
          if (field) fieldErrors[field] = msg;
        }
      }
      if (hasErrors(fieldErrors)) setErrors(fieldErrors);
      else setFormError(getErrorMessage(error, 'Kayıt tamamlanamadı.'));
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Hesap oluştur"
      intro={
        <>
          Zaten hesabın var mı?{' '}
          <Link
            to="/login"
            state={from ? ({ from } satisfies LocationState) : undefined}
            className="font-medium text-quink underline-offset-4 hover:underline"
          >
            Giriş yap
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-5">
        {isGroupInviteRedirect && (
          <div className="flex items-start gap-2.5 rounded-control bg-quink-wash px-3.5 py-2.5 text-sm text-quink-deep">
            <QrCode className="mt-0.5 size-4 shrink-0" />
            <span>Hesabınızı oluşturup giriş yaptıktan sonra grup davetine yönlendirileceksiniz.</span>
          </div>
        )}
        <FormAlert message={formError} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="Ad"
            name="given-name"
            autoComplete="given-name"
            autoFocus
            maxLength={LIMITS.personNameMax + 10}
            value={values.name}
            onChange={set('name')}
            error={errors.name}
          />
          <Input
            label="Soyad"
            name="family-name"
            autoComplete="family-name"
            maxLength={LIMITS.personNameMax + 10}
            value={values.surName}
            onChange={set('surName')}
            error={errors.surName}
          />
        </div>
        <Input
          label="E-posta"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="ornek@universite.edu.tr"
          value={values.email}
          onChange={set('email')}
          error={errors.email}
        />
        <Input
          label="Şifre"
          type="password"
          name="new-password"
          autoComplete="new-password"
          hint={errors.password ? undefined : 'En az 6 karakter'}
          value={values.password}
          onChange={set('password')}
          error={errors.password}
        />
        <Input
          label="Şifre tekrar"
          type="password"
          name="confirm-password"
          autoComplete="new-password"
          value={values.confirm}
          onChange={set('confirm')}
          error={errors.confirm}
        />
        <Button type="submit" size="lg" fullWidth loading={submitting} loadingText="Hesap oluşturuluyor">
          Hesap oluştur
        </Button>
      </form>
    </AuthShell>
  );
}
