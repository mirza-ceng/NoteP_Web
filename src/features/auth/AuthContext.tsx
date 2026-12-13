import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { authApi } from '@/api/authApi';
import { isApiError, MESSAGES, UNAUTHORIZED_EVENT } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { chatStore } from '@/features/assistant/chatStore';
import { attachmentSessionStore } from '@/features/notes/attachmentSessionStore';
import { tokenStorage } from '@/lib/tokenStorage';
import type { UserResponse } from '@/types/api';

/**
 * - `loading`: token var, `/api/auth/me` bekleniyor
 * - `authenticated`: token ve kullanıcı hazır
 * - `unauthenticated`: token yok
 * - `error`: token var ama kullanıcı ağ/sunucu hatası yüzünden yüklenemedi (401 değil)
 */
export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

type AuthContextValue = {
  status: AuthStatus;
  user: UserResponse | null;
  userError: unknown;
  login: (email: string, password: string) => Promise<void>;
  logout: (options?: { expired?: boolean }) => void;
  retryUser: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const ME_STALE_TIME = 5 * 60_000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => tokenStorage.get());
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const meQuery = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: ({ signal }) => authApi.getMe(signal),
    enabled: !!token,
    staleTime: ME_STALE_TIME,
  });

  const logout = useCallback(
    (options: { expired?: boolean } = {}) => {
      tokenStorage.clear();
      tokenRef.current = null;
      setToken(null);
      attachmentSessionStore.clearAll();
      chatStore.resetAll();
      queryClient.clear();
      if (options.expired) {
        toast.error(MESSAGES.sessionExpired, { id: 'session-expired' });
      }
      navigate('/login', { replace: true });
    },
    [navigate, queryClient],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const newToken = await authApi.login({ eMail: email.trim(), password });
      tokenStorage.set(newToken);
      try {
        await queryClient.fetchQuery({
          queryKey: queryKeys.auth.me,
          queryFn: ({ signal }) => authApi.getMe(signal),
          staleTime: ME_STALE_TIME,
        });
      } catch (error) {
        tokenStorage.clear();
        queryClient.removeQueries({ queryKey: queryKeys.auth.me });
        throw error;
      }
      setToken(newToken);
    },
    [queryClient],
  );

  // httpClient 401 aldığında yayılan olay: yalnızca aktif bir oturum varsa kapatılır.
  useEffect(() => {
    const onUnauthorized = () => {
      if (tokenRef.current) logout({ expired: true });
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [logout]);

  // Başka sekmede çıkış/giriş yapılırsa senkronize ol.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== 'jwt_token') return;
      const next = tokenStorage.get();
      if (next === tokenRef.current) return;
      if (!next) logout();
      else {
        queryClient.removeQueries({ queryKey: queryKeys.auth.me });
        setToken(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [logout, queryClient]);

  // /api/auth/me 401 veya 403 dönerse saklanan token geçersizdir; takılı kalmadan /login'e düşür.
  const isInvalidSessionError =
    meQuery.isError &&
    isApiError(meQuery.error) &&
    (meQuery.error.status === 401 || meQuery.error.status === 403);

  useEffect(() => {
    if (token && isInvalidSessionError) {
      logout({ expired: true });
    }
  }, [token, isInvalidSessionError, logout]);

  let status: AuthStatus;
  if (!token) status = 'unauthenticated';
  else if (meQuery.data) status = 'authenticated';
  else if (isInvalidSessionError) status = 'loading';
  else if (meQuery.isError) status = 'error';
  else status = 'loading';

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: token ? (meQuery.data ?? null) : null,
      userError: meQuery.error,
      login,
      logout,
      retryUser: () => void meQuery.refetch(),
    }),
    [status, token, meQuery.data, meQuery.error, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalıdır.');
  return ctx;
}

/** Kimliği doğrulanmış sayfalarda kullanıcıyı non-null olarak döndürür. */
export function useCurrentUser(): UserResponse {
  const { user } = useAuth();
  if (!user) throw new Error('useCurrentUser yalnızca korumalı rotalarda kullanılabilir.');
  return user;
}
