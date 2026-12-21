import { chatApi } from '@/api/chatApi';
import { getErrorMessage, isApiError } from '@/api/httpClient';
import { queryKeys } from '@/api/queryKeys';
import { queryClient } from '@/lib/queryClient';
import type {
  ChatMessageResponse,
  LiveSessionRequest,
  LiveSessionResponse,
  LiveToolSearchRequest,
  LiveToolSearchResponse,
  LiveTurnSyncRequest,
} from '@/types/api';
import { chatStore } from '../chatStore';
import { createMicCapture, type MicCaptureController } from './micCapture';
import { createPcmPlayer, type PcmPlayerController } from './pcmPlayer';

export type LiveVoiceStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'searching_notes'
  | 'speaking'
  | 'error';

export type LiveVoiceErrorCode =
  | 'mic_denied'
  | 'mic_not_found'
  | 'rate_limited'
  | 'inactivity_timeout'
  | 'session_failed'
  | 'connection_lost';

export interface LiveVoiceSnapshot {
  status: LiveVoiceStatus;
  conversationId: number | null;
  muted: boolean;
  micLevel: number;
  userCaption: string;
  assistantCaption: string;
  activeToolQuery: string | null;
  sleeping: boolean;
  error: string | null;
  errorCode: LiveVoiceErrorCode | null;
}

export const INITIAL_LIVE_VOICE_SNAPSHOT: LiveVoiceSnapshot = {
  status: 'idle',
  conversationId: null,
  muted: false,
  micLevel: 0,
  userCaption: '',
  assistantCaption: '',
  activeToolQuery: null,
  sleeping: false,
  error: null,
  errorCode: null,
};

/** 120 sn Gemini Live boşta kalma sınırına düşmeden önce 90 sn'de temiz uyku. */
export const MUTE_IDLE_SLEEP_MS = 90_000;

export interface LiveSessionLike {
  sendClientContent: (params: {
    turns: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
    turnComplete: boolean;
  }) => void;
  sendRealtimeInput: (params: {
    audio?: { data: string; mimeType: string };
    audioStreamEnd?: boolean;
  }) => void;
  sendToolResponse: (params: {
    functionResponses: Array<{
      id?: string;
      name?: string;
      response: Record<string, unknown>;
    }>;
  }) => void;
  close: () => void;
}

export interface LiveServerMessageLike {
  serverContent?: {
    modelTurn?: {
      parts?: Array<{
        inlineData?: { data?: string; mimeType?: string };
      }>;
    };
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    interrupted?: boolean;
    turnComplete?: boolean;
    interactionStatus?: string;
  };
  toolCall?: {
    functionCalls?: Array<{
      id?: string;
      name?: string;
      args?: Record<string, unknown>;
    }>;
  };
  goAway?: { timeLeft?: string };
}

export interface LiveConnectCallbacks {
  onopen?: () => void;
  onmessage: (message: LiveServerMessageLike) => void | Promise<void>;
  onerror?: (event: { message?: string }) => void;
  onclose?: (event: { code?: number; reason?: string }) => void;
}

export interface LiveVoiceDeps {
  createLiveSession: (req: LiveSessionRequest) => Promise<LiveSessionResponse>;
  liveSearchNotes: (req: LiveToolSearchRequest) => Promise<LiveToolSearchResponse>;
  syncLiveTurn: (
    conversationId: number,
    req: LiveTurnSyncRequest,
  ) => Promise<ChatMessageResponse[]>;
  connectLive: (params: {
    ephemeralToken: string;
    model: string;
    callbacks: LiveConnectCallbacks;
  }) => Promise<LiveSessionLike>;
  createMic: (options: {
    onAudioChunk: (base64Pcm16k: string) => void;
    onAudioStreamEnd?: () => void;
    onLevelChange?: (level: number) => void;
  }) => MicCaptureController;
  createPlayer: (options: { onPlayingChange?: (isPlaying: boolean) => void }) => PcmPlayerController;
  onMessagesSynced?: (conversationId: number, messages: ChatMessageResponse[]) => void;
  onConversationCreated?: (conversationId: number) => void;
  muteIdleSleepMs?: number;
}

async function defaultConnectLive(params: {
  ephemeralToken: string;
  model: string;
  callbacks: LiveConnectCallbacks;
}): Promise<LiveSessionLike> {
  // Kod bölme: @google/genai yalnızca sesli sohbet başlatıldığında yüklenir.
  const { GoogleGenAI, Modality } = await import('@google/genai');
  const ai = new GoogleGenAI({
    apiKey: params.ephemeralToken,
    httpOptions: { apiVersion: 'v1beta' },
  });

  const session = await ai.live.connect({
    model: params.model,
    config: {
      responseModalities: [Modality.AUDIO],
    },
    callbacks: {
      onopen: () => params.callbacks.onopen?.(),
      onmessage: (msg) => {
        void params.callbacks.onmessage(msg as LiveServerMessageLike);
      },
      onerror: (err) => {
        params.callbacks.onerror?.({ message: err.message });
      },
      onclose: (event) => {
        params.callbacks.onclose?.({ code: event.code, reason: event.reason });
      },
    },
  });

  return session as unknown as LiveSessionLike;
}

function mapStartError(error: unknown): { code: LiveVoiceErrorCode; message: string } {
  if (isApiError(error)) {
    if (error.status === 429) {
      return {
        code: 'rate_limited',
        message: 'Çok sık sesli oturum başlattınız. Lütfen bir dakika bekleyip tekrar deneyin.',
      };
    }
    return {
      code: 'session_failed',
      message: getErrorMessage(error, 'Sesli oturum başlatılamadı.'),
    };
  }

  if (error instanceof DOMException || error instanceof Error) {
    const name = error.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return {
        code: 'mic_denied',
        message:
          'Mikrofon izni reddedildi. Tarayıcı adres çubuğundan mikrofon iznini açıp tekrar deneyin.',
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        code: 'mic_not_found',
        message: 'Kullanılabilir bir mikrofon bulunamadı.',
      };
    }
  }

  return {
    code: 'session_failed',
    message: getErrorMessage(error, 'Sesli asistan başlatılamadı.'),
  };
}

export interface LiveVoiceClient {
  getSnapshot: () => LiveVoiceSnapshot;
  start: (options?: {
    conversationId?: number | null;
    pageIds?: number[] | null;
    voiceName?: string | null;
  }) => Promise<void>;
  stop: () => Promise<void>;
  toggleMute: () => Promise<void>;
  clearError: () => void;
}

export function createLiveVoiceClient(
  onChange: (snapshot: LiveVoiceSnapshot) => void,
  overrides: Partial<LiveVoiceDeps> = {},
): LiveVoiceClient {
  const deps: LiveVoiceDeps = {
    createLiveSession: chatApi.createLiveSession,
    liveSearchNotes: chatApi.liveSearchNotes,
    syncLiveTurn: chatApi.syncLiveTurn,
    connectLive: defaultConnectLive,
    createMic: createMicCapture,
    createPlayer: createPcmPlayer,
    onMessagesSynced: (conversationId, messages) => {
      chatStore.appendServerMessages(conversationId, messages);
      void queryClient.invalidateQueries({ queryKey: queryKeys.chat.conversations });
      void queryClient.invalidateQueries({ queryKey: queryKeys.chat.messages(conversationId) });
    },
    onConversationCreated: (conversationId) => {
      chatStore.setActiveConversationId(conversationId);
    },
    muteIdleSleepMs: MUTE_IDLE_SLEEP_MS,
    ...overrides,
  };

  let snapshot: LiveVoiceSnapshot = INITIAL_LIVE_VOICE_SNAPSHOT;
  let session: LiveSessionLike | null = null;
  let mic: MicCaptureController | null = null;
  let player: PcmPlayerController | null = null;
  let activeSessionId = 0;
  let lastPageIds: number[] = [];
  let lastVoiceName: string | null = null;
  let intentionalClose = false;
  let muteSleepTimer: ReturnType<typeof setTimeout> | null = null;
  let activeToolCount = 0;
  let isModelSpeaking = false;

  // Sıralı DB senkron kuyruğu ve aktif tur metin tamponu.
  let userTurnBuffer = '';
  let assistantTurnBuffer = '';
  let syncQueue: Promise<void> = Promise.resolve();

  const emit = (patch: Partial<LiveVoiceSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    onChange(snapshot);
  };

  const clearMuteSleepTimer = () => {
    if (muteSleepTimer !== null) {
      clearTimeout(muteSleepTimer);
      muteSleepTimer = null;
    }
  };

  const deriveActiveStatus = (): LiveVoiceStatus => {
    if (activeToolCount > 0) return 'searching_notes';
    if (isModelSpeaking) return 'speaking';
    return 'listening';
  };

  const flushTurnSync = (interrupted = false): Promise<void> => {
    const convId = snapshot.conversationId;
    const userText = userTurnBuffer.trim();
    const assistantText = assistantTurnBuffer.trim();
    userTurnBuffer = '';
    assistantTurnBuffer = '';

    if (!convId || (!userText && !assistantText)) {
      return syncQueue;
    }

    const req: LiveTurnSyncRequest = {
      userTranscript: userText || undefined,
      assistantTranscript: assistantText || undefined,
      ...(interrupted ? { interrupted: true } : {}),
    };

    syncQueue = syncQueue
      .then(async () => {
        const saved = await deps.syncLiveTurn(convId, req);
        if (saved && saved.length > 0) {
          deps.onMessagesSynced?.(convId, saved);
        }
      })
      .catch(() => {
        // Senkron hatası aktif ses akışını kesmez.
      });

    return syncQueue;
  };

  const cleanupTransport = async () => {
    clearMuteSleepTimer();
    activeToolCount = 0;
    isModelSpeaking = false;

    const currentMic = mic;
    mic = null;
    if (currentMic) {
      await currentMic.stop().catch(() => {});
    }

    const currentSession = session;
    session = null;
    if (currentSession) {
      try {
        currentSession.close();
      } catch {
        // Zaten kapalı olabilir.
      }
    }

    const currentPlayer = player;
    player = null;
    if (currentPlayer) {
      await currentPlayer.close().catch(() => {});
    }
  };

  const handleServerMessage = async (mySessionId: number, msg: LiveServerMessageLike) => {
    if (mySessionId !== activeSessionId) return;

    if (msg.goAway) {
      intentionalClose = true;
      await flushTurnSync(false);
      await cleanupTransport();
      emit({
        status: 'idle',
        sleeping: true,
        micLevel: 0,
        activeToolQuery: null,
        userCaption: '',
        assistantCaption: '',
      });
      return;
    }

    const content = msg.serverContent;
    if (content?.inputTranscription?.text) {
      userTurnBuffer += content.inputTranscription.text;
      emit({ userCaption: userTurnBuffer.trim() });
    }

    if (content?.outputTranscription?.text) {
      assistantTurnBuffer += content.outputTranscription.text;
      emit({ assistantCaption: assistantTurnBuffer.trim() });
    }

    if (content?.interrupted === true) {
      player?.interrupt();
      isModelSpeaking = false;
      await flushTurnSync(true);
      emit({
        status: deriveActiveStatus(),
        userCaption: '',
        assistantCaption: '',
      });
    } else if (content?.modelTurn?.parts) {
      for (const part of content.modelTurn.parts) {
        const audioData = part.inlineData?.data;
        if (audioData) {
          player?.enqueueBase64Pcm(audioData);
        }
      }
    }

    if (msg.toolCall?.functionCalls) {
      for (const call of msg.toolCall.functionCalls) {
        if (call.name === 'search_notes') {
          const query = String(call.args?.query ?? '').trim();
          activeToolCount += 1;
          emit({ status: 'searching_notes', activeToolQuery: query || null });

          try {
            const ragRes = await deps.liveSearchNotes({
              query: query || 'notlar',
              excludedPageIds: lastPageIds,
            });
            if (mySessionId !== activeSessionId) return;
            session?.sendToolResponse({
              functionResponses: [
                {
                  id: call.id,
                  name: call.name,
                  response: { results: ragRes.chunks },
                },
              ],
            });
          } catch {
            if (mySessionId !== activeSessionId) return;
            session?.sendToolResponse({
              functionResponses: [
                {
                  id: call.id,
                  name: call.name,
                  response: { results: [], error: 'Not araması sırasında hata oluştu.' },
                },
              ],
            });
          } finally {
            activeToolCount = Math.max(0, activeToolCount - 1);
            if (mySessionId === activeSessionId) {
              emit({
                status: deriveActiveStatus(),
                activeToolQuery: activeToolCount > 0 ? snapshot.activeToolQuery : null,
              });
            }
          }
        }
      }
    }

    const turnDone =
      content?.turnComplete === true && content.interactionStatus !== 'IN_PROGRESS';
    if (turnDone) {
      await flushTurnSync(false);
      if (mySessionId === activeSessionId) {
        emit({
          userCaption: '',
          assistantCaption: '',
          status: deriveActiveStatus(),
        });
      }
    }
  };

  const start: LiveVoiceClient['start'] = async (options = {}) => {
    if (snapshot.status === 'connecting') return;

    const mySessionId = ++activeSessionId;
    intentionalClose = false;
    userTurnBuffer = '';
    assistantTurnBuffer = '';
    lastPageIds = options.pageIds ? Array.from(new Set(options.pageIds)) : [];
    lastVoiceName = options.voiceName ?? null;

    await cleanupTransport();

    emit({
      status: 'connecting',
      muted: false,
      micLevel: 0,
      userCaption: '',
      assistantCaption: '',
      activeToolQuery: null,
      sleeping: false,
      error: null,
      errorCode: null,
    });

    try {
      const requestedConversationId =
        options.conversationId !== undefined ? options.conversationId : snapshot.conversationId;
      const liveSession = await deps.createLiveSession({
        conversationId: requestedConversationId,
        pageIds: lastPageIds,
        voiceName: lastVoiceName,
      });

      if (mySessionId !== activeSessionId) return;

      emit({ conversationId: liveSession.conversationId });
      deps.onConversationCreated?.(liveSession.conversationId);

      player = deps.createPlayer({
        onPlayingChange: (playing) => {
          if (mySessionId !== activeSessionId) return;
          isModelSpeaking = playing;
          if (snapshot.status !== 'idle' && snapshot.status !== 'error') {
            emit({ status: deriveActiveStatus() });
          }
        },
      });

      const connected = await deps.connectLive({
        ephemeralToken: liveSession.ephemeralToken,
        model: liveSession.model || 'gemini-4-live',
        callbacks: {
          onmessage: (msg) => handleServerMessage(mySessionId, msg),
          onerror: () => {
            if (mySessionId !== activeSessionId || intentionalClose) return;
            emit({
              error: 'Sesli bağlantıda bir kesinti oluştu.',
              errorCode: 'connection_lost',
            });
          },
          onclose: (event) => {
            if (mySessionId !== activeSessionId || intentionalClose) return;
            void flushTurnSync(false);
            void cleanupTransport();
            if (event.code === 1008) {
              emit({
                status: 'error',
                errorCode: 'inactivity_timeout',
                error:
                  'Sesli oturum 2 dakika hareketsizlik nedeniyle kapandı. Devam etmek için yeniden bağlanabilirsiniz.',
                micLevel: 0,
                activeToolQuery: null,
              });
            } else {
              emit({
                status: 'error',
                errorCode: 'connection_lost',
                error: 'Sesli oturum beklenmedik şekilde kapandı.',
                micLevel: 0,
                activeToolQuery: null,
              });
            }
          },
        },
      });

      if (mySessionId !== activeSessionId) {
        connected.close();
        return;
      }

      session = connected;

      // Geçmiş 20 mesajı session çözümlendikten hemen sonra yükle.
      if (liveSession.initialHistory.length > 0) {
        session.sendClientContent({
          turns: liveSession.initialHistory.map((turn) => ({
            role: turn.role,
            parts: [{ text: turn.text }],
          })),
          turnComplete: true,
        });
      }

      mic = deps.createMic({
        onAudioChunk: (base64Pcm16k) => {
          if (mySessionId !== activeSessionId || !session) return;
          session.sendRealtimeInput({
            audio: { data: base64Pcm16k, mimeType: 'audio/pcm;rate=16000' },
          });
        },
        onAudioStreamEnd: () => {
          if (mySessionId !== activeSessionId || !session) return;
          session.sendRealtimeInput({ audioStreamEnd: true });
        },
        onLevelChange: (level) => {
          if (mySessionId !== activeSessionId) return;
          emit({ micLevel: level });
        },
      });

      await mic.start();

      if (mySessionId !== activeSessionId) {
        await cleanupTransport();
        return;
      }

      emit({ status: 'listening' });
    } catch (error) {
      if (mySessionId !== activeSessionId) return;
      intentionalClose = true;
      await cleanupTransport();
      const mapped = mapStartError(error);
      emit({
        status: 'error',
        error: mapped.message,
        errorCode: mapped.code,
        micLevel: 0,
        activeToolQuery: null,
      });
    }
  };

  const stop = async () => {
    intentionalClose = true;
    activeSessionId += 1;
    await flushTurnSync(false);
    await cleanupTransport();
    emit({
      status: 'idle',
      conversationId: null,
      muted: false,
      micLevel: 0,
      userCaption: '',
      assistantCaption: '',
      activeToolQuery: null,
      sleeping: false,
      error: null,
      errorCode: null,
    });
  };

  const toggleMute = async () => {
    // Uyku modundaysa yeniden açışta yeni token ile otomatik bağlan.
    if (snapshot.sleeping && snapshot.status === 'idle') {
      await start({
        conversationId: snapshot.conversationId,
        pageIds: lastPageIds,
        voiceName: lastVoiceName,
      });
      return;
    }

    if (!mic || snapshot.status === 'idle' || snapshot.status === 'connecting') return;

    const nextMuted = !snapshot.muted;
    mic.setMuted(nextMuted);
    emit({ muted: nextMuted });

    if (nextMuted) {
      clearMuteSleepTimer();
      muteSleepTimer = setTimeout(() => {
        if (!snapshot.muted || snapshot.status === 'idle') return;
        intentionalClose = true;
        activeSessionId += 1;
        void flushTurnSync(false).finally(() => {
          void cleanupTransport().then(() => {
            emit({
              status: 'idle',
              sleeping: true,
              micLevel: 0,
              activeToolQuery: null,
            });
          });
        });
      }, deps.muteIdleSleepMs);
    } else {
      clearMuteSleepTimer();
    }
  };

  const clearError = () => {
    emit({ error: null, errorCode: null });
  };

  return {
    getSnapshot: () => snapshot,
    start,
    stop,
    toggleMute,
    clearError,
  };
}
