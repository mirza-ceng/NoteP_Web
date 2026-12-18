/**
 * Görüntüleme formatlayıcıları.
 * Backend `LocalDateTime` değerlerini saat dilimi olmadan gönderir; bunlar yerel saat kabul edilir.
 */

/** ISO metni (veya Jackson dizi biçimi [y, m, d, h, min, s]) → Date. Geçersizse null. */
export function parseApiDate(value: string | number[] | null | undefined): Date | null {
  if (value === null || value === undefined) return null;

  if (Array.isArray(value)) {
    const [y, m = 1, d = 1, h = 0, min = 0, s = 0] = value;
    if (y === undefined) return null;
    const date = new Date(y, m - 1, d, h, min, s);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const text = String(value).trim();
  if (!text) return null;

  // Saat dilimsiz "YYYY-MM-DDTHH:mm:ss(.ffffff)" → yerel saat olarak ayrıştır.
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/.exec(text);
  if (match) {
    const [, y, mo, d, h = '0', mi = '0', s = '0'] = match;
    const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Bayt değerini okunur biçime çevirir: `B`, `KB` (1 ondalık), `MB` (1 ondalık). */
export function formatFileSize(bytes: number | null | undefined): string {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

/** Sohbet listesi tarihi: bugün `HH:mm`, dün `Dün`, aksi halde `G.A.YYYY`. */
export function formatConversationDate(value: string | number[] | null | undefined, now: Date = new Date()): string {
  const date = parseApiDate(value);
  if (!date) return '';

  if (isSameDay(date, now)) return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameDay(date, yesterday)) return 'Dün';

  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
}

/** Mesaj saati: `HH:mm`. */
export function formatMessageTime(value: string | number[] | null | undefined): string {
  const date = parseApiDate(value);
  if (!date) return '';
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Tam tarih ve saat: `GG.AA.YYYY HH:mm`. */
export function formatDateTime(value: string | number[] | null | undefined): string {
  const date = parseApiDate(value);
  if (!date) return '';
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}
