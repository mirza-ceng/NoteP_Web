/**
 * Türkçe duyarlı arama kesiti (snippet), filtreleme, sıralama ve vurgulama yardımcıları.
 */

import type { PageResponse } from '@/types/api';

export type NoteSortBy = 'newest' | 'oldest' | 'title-asc' | 'title-desc';

export type HighlightSegment = {
  text: string;
  match: boolean;
};

/**
 * Notları Türkçe karakter duyarlı şekilde başlık, içerik ve (opsiyonel) yazar adında filtreler.
 */
export function filterPagesByQuery(
  pages: PageResponse[],
  query: string,
  options: { includeOwner?: boolean } = {},
): PageResponse[] {
  const normalized = query.trim().toLocaleLowerCase('tr-TR');
  if (!normalized) return pages;

  const { includeOwner = false } = options;
  return pages.filter(
    (p) =>
      p.title.toLocaleLowerCase('tr-TR').includes(normalized) ||
      p.content.toLocaleLowerCase('tr-TR').includes(normalized) ||
      (includeOwner && (p.ownerName ?? '').toLocaleLowerCase('tr-TR').includes(normalized)),
  );
}

/**
 * Notları seçili sıralama ölçütüne göre yeni bir dizide sıralar.
 */
export function sortPages(pages: PageResponse[], sortBy: NoteSortBy): PageResponse[] {
  const sorted = [...pages];
  sorted.sort((a, b) => {
    if (sortBy === 'newest') return b.id - a.id;
    if (sortBy === 'oldest') return a.id - b.id;
    if (sortBy === 'title-asc') return a.title.localeCompare(b.title, 'tr-TR');
    return b.title.localeCompare(a.title, 'tr-TR');
  });
  return sorted;
}

/**
 * Metni `query` eşleşmelerine göre parçalara böler (Türkçe büyük/küçük harf duyarsız).
 */
export function splitBySearchQuery(text: string, query: string): HighlightSegment[] {
  const trimmed = query.trim();
  if (!trimmed || !text) {
    return text ? [{ text, match: false }] : [];
  }

  const lowerText = text.toLocaleLowerCase('tr-TR');
  const lowerQuery = trimmed.toLocaleLowerCase('tr-TR');
  if (!lowerQuery) return [{ text, match: false }];

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerQuery, cursor);
    if (idx === -1) {
      segments.push({ text: text.slice(cursor), match: false });
      break;
    }
    if (idx > cursor) {
      segments.push({ text: text.slice(cursor, idx), match: false });
    }
    const end = Math.min(text.length, idx + lowerQuery.length);
    segments.push({ text: text.slice(idx, end), match: true });
    cursor = end;
  }

  return segments;
}

/**
 * Aranan kelime notun ortasında veya sonundaysa, eşleşmenin çevresinden temiz bir kesit üretir.
 * Eşleşme zaten metnin başındaysa veya yalnızca başlıkta geçiyorsa metni baştan bırakır.
 */
export function buildSearchSnippet(
  content: string,
  query: string,
  options: { headThreshold?: number; contextBefore?: number; maxLength?: number } = {},
): string {
  const trimmed = query.trim();
  if (!trimmed || !content) return content;

  const { headThreshold = 90, contextBefore = 55, maxLength = 220 } = options;
  const lowerContent = content.toLocaleLowerCase('tr-TR');
  const lowerQuery = trimmed.toLocaleLowerCase('tr-TR');
  const matchIdx = lowerContent.indexOf(lowerQuery);

  if (matchIdx === -1 || matchIdx <= headThreshold) {
    return content;
  }

  let start = Math.max(0, matchIdx - contextBefore);
  if (start > 0) {
    // Kelime ortasından kesmemek için yakın bir boşluğa hizala.
    const nextSpace = content.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace < matchIdx && nextSpace - start <= 18) {
      start = nextSpace + 1;
    }
  }

  const end = Math.min(content.length, start + maxLength);
  const slice = content.slice(start, end).trim();
  const prefix = start > 0 ? '…' : '';
  const suffix = end < content.length ? '…' : '';
  return `${prefix}${slice}${suffix}`;
}
