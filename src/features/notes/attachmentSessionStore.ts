import { useSyncExternalStore } from 'react';
import { env } from '@/config/env';
import type { AttachmentResponse } from '@/types/api';

type PageAttachmentDelta = {
  added: AttachmentResponse[];
  removedIds: Set<number>;
};

const deltas = new Map<number, PageAttachmentDelta>();
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

export const attachmentSessionStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getVersion() {
    return version;
  },

  recordAdded(pageId: number, attachment: AttachmentResponse) {
    const current = deltas.get(pageId) ?? { added: [], removedIds: new Set<number>() };
    current.removedIds.delete(attachment.id);
    const filtered = current.added.filter((item) => item.id !== attachment.id);
    deltas.set(pageId, {
      added: [...filtered, attachment],
      removedIds: current.removedIds,
    });
    emit();
  },

  recordRemoved(pageId: number, attachmentId: number) {
    const current = deltas.get(pageId) ?? { added: [], removedIds: new Set<number>() };
    current.removedIds.add(attachmentId);
    deltas.set(pageId, {
      added: current.added.filter((item) => item.id !== attachmentId),
      removedIds: current.removedIds,
    });
    emit();
  },

  clearPage(pageId: number) {
    if (deltas.delete(pageId)) emit();
  },

  clearAll() {
    if (deltas.size > 0) {
      deltas.clear();
      emit();
    }
  },

  /**
   * Sunucuda `GET /api/pages/{id}/attachments` bulunmadığında (404/405),
   * varsa `PageResponse.attachments` taban listesini oturum içi eklenen/silinenlerle birleştirir.
   */
  resolveLocalList(pageId: number, seed?: AttachmentResponse[] | null): AttachmentResponse[] {
    const delta = deltas.get(pageId);
    const base = Array.isArray(seed) ? seed : [];
    if (!delta) return base;

    const merged = new Map<number, AttachmentResponse>();
    for (const item of base) {
      if (!delta.removedIds.has(item.id)) merged.set(item.id, item);
    }
    for (const item of delta.added) {
      if (!delta.removedIds.has(item.id)) merged.set(item.id, item);
    }
    return Array.from(merged.values());
  },
};

export function useSessionAttachments(
  pageId: number,
  seed?: AttachmentResponse[] | null,
): AttachmentResponse[] {
  useSyncExternalStore(attachmentSessionStore.subscribe, attachmentSessionStore.getVersion);
  return attachmentSessionStore.resolveLocalList(pageId, seed);
}

/** `fileUrl` tam URL veya sunucu göreli yoluysa güvenli açılabilir adrese dönüştürür; boşsa `null`. */
export function resolveAttachmentUrl(fileUrl: string | null | undefined): string | null {
  const raw = (fileUrl ?? '').trim();
  if (!raw) return null;
  if (/^(https?:|blob:|data:)/i.test(raw)) return raw;
  return `${env.apiBaseUrl}${raw.startsWith('/') ? raw : `/${raw}`}`;
}
