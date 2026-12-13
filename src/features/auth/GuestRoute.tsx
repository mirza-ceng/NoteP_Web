import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { FullScreenLoader } from '@/components/ui';
import { useAuth } from './AuthContext';
import type { LocationState } from './ProtectedRoute';

/** Oturum açık kullanıcıyı /login ve /register'dan /notes'a yönlendirir. */
export function GuestRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullScreenLoader label="Oturum açılıyor" />;
  if (status === 'authenticated') {
    const from = (location.state as LocationState)?.from;
    const safeTarget = from && from !== '/login' && from !== '/register' ? from : '/notes';
    return <Navigate to={safeTarget} replace />;
  }
  return <Outlet />;
}
