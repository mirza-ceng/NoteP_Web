import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button, ErrorState, FullScreenLoader } from '@/components/ui';
import { getErrorMessage } from '@/api/httpClient';
import { useAuth } from './AuthContext';

export type LocationState = { from?: string; email?: string } | null;

/** Oturumsuz kullanıcıyı /login'e yönlendirir; dönüşte gelinen sayfaya geri götürür. */
export function ProtectedRoute() {
  const { status, userError, retryUser, logout } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullScreenLoader label="Oturum açılıyor" />;

  if (status === 'unauthenticated') {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from } satisfies LocationState} />;
  }

  if (status === 'error') {
    return (
      <div className="grid min-h-dvh place-items-center bg-paper px-4">
        <div className="w-full max-w-md rounded-sheet bg-sheet shadow-sheet">
          <ErrorState
            title="Hesap bilgileri yüklenemedi"
            description={getErrorMessage(userError)}
            onRetry={retryUser}
          />
          <div className="-mt-8 flex justify-center pb-8">
            <Button variant="ghost" size="sm" onClick={() => logout()}>
              Çıkış yap
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
