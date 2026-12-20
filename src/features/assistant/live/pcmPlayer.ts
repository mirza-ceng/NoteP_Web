import { base64ToFloat32Pcm, LIVE_OUTPUT_SAMPLE_RATE } from './pcmUtils';

export interface PcmPlayerController {
  enqueueBase64Pcm: (base64Pcm24k: string) => void;
  interrupt: () => void;
  close: () => Promise<void>;
}

export interface PcmPlayerOptions {
  onPlayingChange?: (isPlaying: boolean) => void;
}

/**
 * Gemini 4 Live'dan gelen 24 kHz 16-bit LE mono PCM parçalarını kesintisiz
 * (`nextStartTime` zamanlayıcısıyla) çalar ve `interrupt()` ile anında susturur.
 */
export function createPcmPlayer(options: PcmPlayerOptions = {}): PcmPlayerController {
  let audioCtx: AudioContext | null = null;
  let nextStartTime = 0;
  const activeSources = new Set<AudioBufferSourceNode>();
  let isPlaying = false;

  const setPlaying = (next: boolean) => {
    if (isPlaying === next) return;
    isPlaying = next;
    options.onPlayingChange?.(next);
  };

  const ensureContext = (): AudioContext => {
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new window.AudioContext({ sampleRate: LIVE_OUTPUT_SAMPLE_RATE });
      nextStartTime = audioCtx.currentTime;
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  };

  const enqueueBase64Pcm = (base64Pcm24k: string) => {
    const samples = base64ToFloat32Pcm(base64Pcm24k);
    if (samples.length === 0) return;

    const ctx = ensureContext();
    const buffer = ctx.createBuffer(1, samples.length, LIVE_OUTPUT_SAMPLE_RATE);
    buffer.copyToChannel(new Float32Array(samples), 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (nextStartTime < now) {
      nextStartTime = now;
    }
    const startAt = nextStartTime;
    nextStartTime = startAt + buffer.duration;

    activeSources.add(source);
    setPlaying(true);

    source.onended = () => {
      activeSources.delete(source);
      source.disconnect();
      if (activeSources.size === 0) {
        setPlaying(false);
      }
    };

    source.start(startAt);
  };

  const interrupt = () => {
    for (const source of activeSources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Zaten durmuş olabilir.
      }
      source.disconnect();
    }
    activeSources.clear();
    if (audioCtx && audioCtx.state !== 'closed') {
      nextStartTime = audioCtx.currentTime;
    } else {
      nextStartTime = 0;
    }
    setPlaying(false);
  };

  const close = async () => {
    interrupt();
    if (audioCtx) {
      const ctx = audioCtx;
      audioCtx = null;
      if (ctx.state !== 'closed') {
        await ctx.close().catch(() => {});
      }
    }
  };

  return { enqueueBase64Pcm, interrupt, close };
}
