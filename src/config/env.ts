const DEFAULT_API_BASE_URL = 'https://notep.onrender.com';

export function normalizeBaseUrl(value: string | undefined): string {
  const raw = (value ?? '').trim() || DEFAULT_API_BASE_URL;
  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(raw)
      ? `http://${raw}`
      : `https://${raw}`;
  return withProtocol.replace(/\/+$/, '');
}

export const env = {
  apiBaseUrl: normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL),
} as const;
