import { useSyncExternalStore } from 'react';
import { UNAUTHORIZED_EVENT } from '@/api/httpClient';
import {
  createLiveVoiceClient,
  INITIAL_LIVE_VOICE_SNAPSHOT,
  type LiveVoiceSnapshot,
} from './liveVoiceClient';

let snapshot: LiveVoiceSnapshot = INITIAL_LIVE_VOICE_SNAPSHOT;
const listeners = new Set<() => void>();

const client = createLiveVoiceClient((next) => {
  snapshot = next;
  for (const listener of listeners) listener();
});

if (typeof window !== 'undefined') {
  window.addEventListener(UNAUTHORIZED_EVENT, () => {
    void client.stop();
  });
}

export const liveVoiceStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getSnapshot(): LiveVoiceSnapshot {
    return snapshot;
  },

  start: client.start,
  stop: client.stop,
  toggleMute: client.toggleMute,
  clearError: client.clearError,
};

export function useLiveVoiceStore(): LiveVoiceSnapshot {
  return useSyncExternalStore(liveVoiceStore.subscribe, liveVoiceStore.getSnapshot);
}
