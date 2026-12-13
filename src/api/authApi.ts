import { ApiError, http } from './httpClient';
import type {
  ApiMessageResponse,
  UserLoginRequest,
  UserPasswordUpdateRequest,
  UserRegisterRequest,
  UserResponse,
} from '@/types/api';

/**
 * Login yanıtı düz metin JWT'dir. Gövde `{` ile başlarsa JSON fallback uygulanır
 * (`token` / `accessToken`). Tırnaklı JSON string ("abc") da desteklenir.
 */
export function parseLoginToken(raw: string | undefined): string {
  const text = (raw ?? '').trim();
  let token = text;

  if (text.startsWith('{')) {
    try {
      const data = JSON.parse(text) as { token?: unknown; accessToken?: unknown };
      const candidate = data.token ?? data.accessToken;
      token = typeof candidate === 'string' ? candidate.trim() : '';
    } catch {
      token = '';
    }
  } else if (text.startsWith('"') && text.endsWith('"') && text.length >= 2) {
    token = text.slice(1, -1).trim();
  }

  if (!token) {
    throw new ApiError('Giriş yanıtında oturum anahtarı bulunamadı.', { status: 200, kind: 'parse' });
  }
  return token;
}

export const authApi = {
  register: (data: UserRegisterRequest) =>
    http.post<ApiMessageResponse>('/api/auth/register', data, { authRedirect: false }),

  /** Başarılı girişte JWT'yi döndürür (kaydetme işini AuthContext yapar). */
  login: async (data: UserLoginRequest): Promise<string> => {
    const raw = await http.post<string>('/api/auth/login', data, {
      responseType: 'text',
      authRedirect: false,
    });
    return parseLoginToken(raw);
  },

  getMe: (signal?: AbortSignal) => http.get<UserResponse>('/api/auth/me', { signal }),

  updatePassword: (data: UserPasswordUpdateRequest) =>
    http.put<ApiMessageResponse>('/api/auth/update', data),
};
