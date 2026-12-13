import { env } from '@/config/env';
import { tokenStorage } from '@/lib/tokenStorage';
import type { ApiErrorBody } from '@/types/api';

/** 401 alındığında yayınlanan global olay (AuthContext dinler). */
export const UNAUTHORIZED_EVENT = 'auth:unauthorized';

export const MESSAGES = {
  sessionExpired: 'Oturum süresi doldu. Lütfen tekrar giriş yapın.',
  network: 'Sunucuya bağlanılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
  timeout: 'Sunucu zamanında yanıt vermedi. Lütfen biraz sonra tekrar deneyin.',
  unknown: 'Bilinmeyen hata',
} as const;

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'parse';

export class ApiError extends Error {
  readonly status: number;
  readonly kind: ApiErrorKind;
  readonly data: ApiErrorBody | null;

  constructor(message: string, options: { status?: number; kind: ApiErrorKind; data?: ApiErrorBody | null }) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.kind = options.kind;
    this.data = options.data ?? null;
  }

  get isUnauthorized() {
    return this.status === 401;
  }
  get isForbidden() {
    return this.status === 403;
  }
  get isNotFound() {
    return this.status === 404;
  }
  /** Alan bazlı backend validasyon hataları (400). */
  get validationErrors(): Record<string, string> {
    return this.data?.validationErrors ?? {};
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Herhangi bir hatadan kullanıcıya gösterilebilir mesaj üretir. */
export function getErrorMessage(error: unknown, fallback: string = MESSAGES.unknown): string {
  if (isApiError(error)) return error.message || fallback;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export type RequestOptions = {
  method?: HttpMethod;
  /** Düz nesne → JSON, `FormData` → multipart (Content-Type tarayıcıya bırakılır). */
  body?: unknown;
  /** `text`: yanıt gövdesi düz metin olarak döner (ör. login JWT). */
  responseType?: 'json' | 'text';
  /**
   * false ise 401 yanıtı oturum sonlandırma olayı tetiklemez ve backend mesajı korunur
   * (login/register gibi kimlik doğrulama öncesi istekler için).
   */
  authRedirect?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
};

const DEFAULT_TIMEOUT_MS = 30_000;

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${env.apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;
}

function isEmptyBody(res: Response): boolean {
  return res.status === 204 || res.status === 205 || res.headers.get('content-length') === '0';
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function extractErrorMessage(data: unknown, rawText: string): string {
  if (data && typeof data === 'object') {
    const body = data as ApiErrorBody;
    const msg = body.error ?? body.message;
    return typeof msg === 'string' && msg.trim() ? msg : MESSAGES.unknown;
  }
  // Düz metin gövde (JSON değil). HTML hata sayfalarını kullanıcıya göstermeyiz.
  const text = rawText.trim();
  if (text && !text.startsWith('<') && text.length < 300) return text;
  return MESSAGES.unknown;
}

/** Abort sinyallerini birleştirir (kullanıcı iptali + zaman aşımı). */
function linkSignals(timeoutMs: number, external?: AbortSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    isTimedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onAbort);
    },
  };
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    responseType = 'json',
    authRedirect = true,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: externalSignal,
    headers: extraHeaders,
  } = options;

  const headers: Record<string, string> = { Accept: 'application/json, text/plain, */*', ...extraHeaders };
  const token = tokenStorage.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    // Content-Type eklenmez: tarayıcı multipart boundary değerini kendisi üretir.
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const { signal, isTimedOut, cleanup } = linkSignals(timeoutMs, externalSignal);

  let res: Response;
  try {
    res = await fetch(buildUrl(path), { method, headers, body: payload, signal });
  } catch (err) {
    cleanup();
    if (isTimedOut()) throw new ApiError(MESSAGES.timeout, { kind: 'timeout' });
    if (externalSignal?.aborted) throw err; // Kullanıcı/Query iptali: olduğu gibi yayılır.
    throw new ApiError(MESSAGES.network, { kind: 'network' });
  }

  let rawText = '';
  try {
    rawText = isEmptyBody(res) ? '' : await res.text();
  } catch {
    cleanup();
    if (isTimedOut()) throw new ApiError(MESSAGES.timeout, { kind: 'timeout' });
    throw new ApiError(MESSAGES.network, { kind: 'network' });
  }
  cleanup();

  if (!res.ok) {
    const data = (rawText ? tryParseJson(rawText) : undefined) as ApiErrorBody | undefined;

    if (res.status === 401 && authRedirect) {
      tokenStorage.clear();
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
      throw new ApiError(MESSAGES.sessionExpired, { status: 401, kind: 'http', data });
    }

    // 403 dahil: oturum kapatılmaz, backend mesajı korunur.
    throw new ApiError(extractErrorMessage(data, rawText), { status: res.status, kind: 'http', data });
  }

  if (!rawText) return undefined as T;
  if (responseType === 'text') return rawText as T;

  const parsed = tryParseJson(rawText);
  if (parsed === undefined) {
    throw new ApiError('Sunucudan beklenmeyen bir yanıt alındı.', { status: res.status, kind: 'parse' });
  }
  return parsed as T;
}

export const http = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'PUT', body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'DELETE' }),
};
