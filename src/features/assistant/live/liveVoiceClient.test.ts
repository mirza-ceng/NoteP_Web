import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/httpClient';
import type { ChatMessageResponse, LiveSessionResponse } from '@/types/api';
import {
  createLiveVoiceClient,
  type LiveConnectCallbacks,
  type LiveSessionLike,
  type LiveVoiceSnapshot,
} from './liveVoiceClient';

function createHarness(options: { muteIdleSleepMs?: number } = {}) {
  const snapshots: LiveVoiceSnapshot[] = [];
  let callbacks: LiveConnectCallbacks | null = null;
  let micChunk: ((chunk: string) => void) | null = null;
  let micStreamEnd: (() => void) | null = null;
  let playerPlaying: ((playing: boolean) => void) | null = null;

  const sessionMock: LiveSessionLike = {
    sendClientContent: vi.fn(),
    sendRealtimeInput: vi.fn(),
    sendToolResponse: vi.fn(),
    close: vi.fn(),
  };

  const micMock = {
    start: vi.fn(async () => {}),
    setMuted: vi.fn(),
    stop: vi.fn(async () => {}),
  };

  const playerMock = {
    enqueueBase64Pcm: vi.fn(),
    interrupt: vi.fn(),
    close: vi.fn(async () => {}),
  };

  const liveSessionResponse: LiveSessionResponse = {
    conversationId: 88,
    ephemeralToken: 'auth_tokens/test-ephemeral',
    model: 'gemini-4-live',
    expiresAt: '2026-12-21T02:00:00',
    initialHistory: [
      { role: 'user', text: 'Merhaba' },
      { role: 'model', text: 'Selam, nasıl yardımcı olayım?' },
    ],
  };

  const createLiveSession = vi.fn(async () => liveSessionResponse);
  const liveSearchNotes = vi.fn(async () => ({
    chunks: [
      {
        pageId: 12,
        pageTitle: 'Fizik 101',
        chunkIndex: 0,
        content: 'Entropi kapalı sistemlerde azalmaz.',
        similarity: 0.91,
      },
    ],
  }));
  const syncLiveTurn = vi.fn(
    async (_convId: number, req): Promise<ChatMessageResponse[]> => {
      const result: ChatMessageResponse[] = [];
      if (req.userTranscript) {
        result.push({
          id: 501,
          role: 'USER',
          content: req.userTranscript,
          createdDate: '2026-12-21T01:50:00',
        });
      }
      if (req.assistantTranscript) {
        result.push({
          id: 502,
          role: 'ASSISTANT',
          content: req.assistantTranscript,
          createdDate: '2026-12-21T01:50:01',
        });
      }
      return result;
    },
  );
  const onMessagesSynced = vi.fn();
  const onConversationCreated = vi.fn();

  const client = createLiveVoiceClient(
    (snap) => {
      snapshots.push(snap);
    },
    {
      createLiveSession,
      liveSearchNotes,
      syncLiveTurn,
      onMessagesSynced,
      onConversationCreated,
      muteIdleSleepMs: options.muteIdleSleepMs ?? 90_000,
      connectLive: vi.fn(async (params) => {
        callbacks = params.callbacks;
        return sessionMock;
      }),
      createMic: (opts) => {
        micChunk = opts.onAudioChunk;
        micStreamEnd = opts.onAudioStreamEnd ?? null;
        return micMock;
      },
      createPlayer: (opts) => {
        playerPlaying = opts.onPlayingChange ?? null;
        return playerMock;
      },
    },
  );

  return {
    client,
    snapshots,
    sessionMock,
    micMock,
    playerMock,
    createLiveSession,
    liveSearchNotes,
    syncLiveTurn,
    onMessagesSynced,
    onConversationCreated,
    getCallbacks: () => callbacks!,
    emitMicChunk: (chunk: string) => micChunk?.(chunk),
    emitMicStreamEnd: () => micStreamEnd?.(),
    emitPlayerPlaying: (playing: boolean) => playerPlaying?.(playing),
  };
}

describe('liveVoiceClient', () => {
  it('oturumu başlatır, geçmişi turnComplete: true ile yükler ve mikrofon PCM paketlerini audio anahtarıyla gönderir', async () => {
    const h = createHarness();

    await h.client.start({ conversationId: null, pageIds: [7, 7, 9] });

    expect(h.createLiveSession).toHaveBeenCalledWith({
      conversationId: null,
      pageIds: [7, 9],
      voiceName: null,
    });
    expect(h.onConversationCreated).toHaveBeenCalledWith(88);
    expect(h.sessionMock.sendClientContent).toHaveBeenCalledWith({
      turns: [
        { role: 'user', parts: [{ text: 'Merhaba' }] },
        { role: 'model', parts: [{ text: 'Selam, nasıl yardımcı olayım?' }] },
      ],
      turnComplete: true,
    });
    expect(h.client.getSnapshot().status).toBe('listening');

    h.emitMicChunk('AQID');
    expect(h.sessionMock.sendRealtimeInput).toHaveBeenCalledWith({
      audio: { data: 'AQID', mimeType: 'audio/pcm;rate=16000' },
    });

    h.emitMicStreamEnd();
    expect(h.sessionMock.sendRealtimeInput).toHaveBeenCalledWith({ audioStreamEnd: true });
  });

  it('aynı onmessage içinde ses + transkripsiyon + search_notes tool çağrısını işler ve turu DB ile senkronlar', async () => {
    const h = createHarness();
    await h.client.start();

    await h.getCallbacks().onmessage({
      serverContent: {
        modelTurn: {
          parts: [{ inlineData: { data: 'PCM24K', mimeType: 'audio/pcm;rate=24000' } }],
        },
        inputTranscription: { text: 'Entropi nedir?' },
        outputTranscription: { text: 'Notuna göre entropi azalmaz.' },
      },
      toolCall: {
        functionCalls: [
          { id: 'call-1', name: 'search_notes', args: { query: 'entropi' } },
        ],
      },
    });

    expect(h.playerMock.enqueueBase64Pcm).toHaveBeenCalledWith('PCM24K');
    expect(h.liveSearchNotes).toHaveBeenCalledWith({ query: 'entropi', excludedPageIds: [] });
    expect(h.sessionMock.sendToolResponse).toHaveBeenCalledWith({
      functionResponses: [
        {
          id: 'call-1',
          name: 'search_notes',
          response: {
            results: [
              {
                pageId: 12,
                pageTitle: 'Fizik 101',
                chunkIndex: 0,
                content: 'Entropi kapalı sistemlerde azalmaz.',
                similarity: 0.91,
              },
            ],
          },
        },
      ],
    });

    expect(h.client.getSnapshot().userCaption).toBe('Entropi nedir?');
    expect(h.client.getSnapshot().assistantCaption).toBe('Notuna göre entropi azalmaz.');

    await h.getCallbacks().onmessage({
      serverContent: { turnComplete: true },
    });

    expect(h.syncLiveTurn).toHaveBeenCalledWith(88, {
      userTranscript: 'Entropi nedir?',
      assistantTranscript: 'Notuna göre entropi azalmaz.',
    });
    expect(h.onMessagesSynced).toHaveBeenCalledWith(88, [
      { id: 501, role: 'USER', content: 'Entropi nedir?', createdDate: '2026-12-21T01:50:00' },
      {
        id: 502,
        role: 'ASSISTANT',
        content: 'Notuna göre entropi azalmaz.',
        createdDate: '2026-12-21T01:50:01',
      },
    ]);
    expect(h.client.getSnapshot().userCaption).toBe('');
    expect(h.client.getSnapshot().assistantCaption).toBe('');
  });

  it('söz kesme (interrupted: true) durumunda sesi anında durdurur ve kesilen turu kaydeder', async () => {
    const h = createHarness();
    await h.client.start();

    h.emitPlayerPlaying(true);
    expect(h.client.getSnapshot().status).toBe('speaking');

    await h.getCallbacks().onmessage({
      serverContent: {
        inputTranscription: { text: 'Dur bi saniye' },
        outputTranscription: { text: 'Şöyle anlatayım...' },
        interrupted: true,
      },
    });

    expect(h.playerMock.interrupt).toHaveBeenCalledTimes(1);
    expect(h.syncLiveTurn).toHaveBeenCalledWith(88, {
      userTranscript: 'Dur bi saniye',
      assistantTranscript: 'Şöyle anlatayım...',
      interrupted: true,
    });
    expect(h.client.getSnapshot().status).toBe('listening');
  });

  it('429 rate limit ve WS 1008 boşta kalma hatalarını anlaşılır Türkçe mesaja çevirir', async () => {
    const h = createHarness();
    h.createLiveSession.mockRejectedValueOnce(
      new ApiError('Too Many Requests', { status: 429, kind: 'http' }),
    );

    await h.client.start();
    expect(h.client.getSnapshot().status).toBe('error');
    expect(h.client.getSnapshot().errorCode).toBe('rate_limited');
    expect(h.client.getSnapshot().error).toContain('Çok sık sesli oturum');

    await h.client.start();
    h.getCallbacks().onclose?.({ code: 1008, reason: 'Session closed due to client inactivity.' });
    await Promise.resolve();

    expect(h.client.getSnapshot().status).toBe('error');
    expect(h.client.getSnapshot().errorCode).toBe('inactivity_timeout');
    expect(h.client.getSnapshot().error).toContain('2 dakika hareketsizlik');
  });

  it('uzun sessize almada uyku moduna geçer ve tekrar açışta yeni oturumla devam eder', async () => {
    vi.useFakeTimers();
    try {
      const h = createHarness({ muteIdleSleepMs: 500 });
      await h.client.start({ conversationId: 88 });

      await h.client.toggleMute();
      expect(h.micMock.setMuted).toHaveBeenCalledWith(true);
      expect(h.client.getSnapshot().muted).toBe(true);

      await vi.advanceTimersByTimeAsync(600);
      expect(h.client.getSnapshot().status).toBe('idle');
      expect(h.client.getSnapshot().sleeping).toBe(true);

      await h.client.toggleMute();
      expect(h.createLiveSession).toHaveBeenCalledTimes(2);
      expect(h.client.getSnapshot().sleeping).toBe(false);
      expect(h.client.getSnapshot().status).toBe('listening');
    } finally {
      vi.useRealTimers();
    }
  });
});
