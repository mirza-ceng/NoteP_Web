import {
  computeRmsLevel,
  downsampleFloat32,
  float32ToInt16Pcm,
  int16PcmToBase64,
  LIVE_INPUT_CHUNK_SAMPLES,
  LIVE_INPUT_SAMPLE_RATE,
} from './pcmUtils';

/**
 * GitHub Pages alt dizin (`/NoteP-Web/`) uyumluluğu için çalışma anında Blob URL
 * üzerinden yüklenen AudioWorkletProcessor kodu. Sabit `/worklet.js` yolu kullanılmaz.
 */
const WORKLET_PROCESSOR_NAME = 'notep-pcm-capture-processor';
const WORKLET_SOURCE = `
class NotePPcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      // Kopya göndererek ses thread'i belleği ile çakışmayı önle.
      this.port.postMessage(input[0].slice());
    }
    return true;
  }
}
registerProcessor('${WORKLET_PROCESSOR_NAME}', NotePPcmCaptureProcessor);
`;

export interface MicCaptureController {
  start: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  stop: () => Promise<void>;
}

export interface MicCaptureOptions {
  onAudioChunk: (base64Pcm16k: string) => void;
  onAudioStreamEnd?: () => void;
  onLevelChange?: (level: number) => void;
}

export function createMicCapture(options: MicCaptureOptions): MicCaptureController {
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let workletNode: AudioWorkletNode | null = null;
  let silentGain: GainNode | null = null;
  let muted = false;
  let stopped = false;

  // 1600 örnek (100 ms @ 16 kHz) biriktirme tamponu.
  let pending = new Int16Array(LIVE_INPUT_CHUNK_SAMPLES);
  let pendingOffset = 0;

  const flushChunk = (samples: Int16Array) => {
    let cursor = 0;
    while (cursor < samples.length) {
      const remaining = LIVE_INPUT_CHUNK_SAMPLES - pendingOffset;
      const toCopy = Math.min(remaining, samples.length - cursor);
      pending.set(samples.subarray(cursor, cursor + toCopy), pendingOffset);
      pendingOffset += toCopy;
      cursor += toCopy;

      if (pendingOffset === LIVE_INPUT_CHUNK_SAMPLES) {
        options.onAudioChunk(int16PcmToBase64(pending));
        pending = new Int16Array(LIVE_INPUT_CHUNK_SAMPLES);
        pendingOffset = 0;
      }
    }
  };

  const handleSamples = (raw: Float32Array, inputSampleRate: number) => {
    if (stopped || muted) return;
    const resampled = downsampleFloat32(raw, inputSampleRate, LIVE_INPUT_SAMPLE_RATE);
    if (resampled.length === 0) return;

    options.onLevelChange?.(computeRmsLevel(resampled));
    const pcm16 = float32ToInt16Pcm(resampled);
    flushChunk(pcm16);
  };

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Tarayıcınız mikrofon erişimini desteklemiyor.');
    }

    stopped = false;
    pending = new Int16Array(LIVE_INPUT_CHUNK_SAMPLES);
    pendingOffset = 0;

    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        sampleRate: LIVE_INPUT_SAMPLE_RATE,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const AudioCtx = window.AudioContext;
    audioCtx = new AudioCtx({ sampleRate: LIVE_INPUT_SAMPLE_RATE });
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const blob = new Blob([WORKLET_SOURCE], { type: 'application/javascript' });
    const blobUrl = URL.createObjectURL(blob);
    try {
      await audioCtx.audioWorklet.addModule(blobUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }

    const captureRate = audioCtx.sampleRate;
    sourceNode = audioCtx.createMediaStreamSource(stream);
    workletNode = new AudioWorkletNode(audioCtx, WORKLET_PROCESSOR_NAME);
    workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (event.data instanceof Float32Array) {
        handleSamples(event.data, captureRate);
      }
    };

    // AudioWorklet grafiğinin çalışması için sıfır kazançla çıkışa bağlanır (kendi sesini duymaz).
    silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;

    sourceNode.connect(workletNode);
    workletNode.connect(silentGain);
    silentGain.connect(audioCtx.destination);
  };

  const setMuted = (nextMuted: boolean) => {
    if (muted === nextMuted) return;
    muted = nextMuted;

    if (stream) {
      for (const track of stream.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }

    if (nextMuted) {
      if (pendingOffset > 0) {
        options.onAudioChunk(int16PcmToBase64(pending.subarray(0, pendingOffset)));
        pending = new Int16Array(LIVE_INPUT_CHUNK_SAMPLES);
        pendingOffset = 0;
      }
      options.onLevelChange?.(0);
      options.onAudioStreamEnd?.();
    }
  };

  const stop = async () => {
    stopped = true;
    pendingOffset = 0;
    options.onLevelChange?.(0);

    if (workletNode) {
      workletNode.port.onmessage = null;
      workletNode.disconnect();
      workletNode = null;
    }
    if (sourceNode) {
      sourceNode.disconnect();
      sourceNode = null;
    }
    if (silentGain) {
      silentGain.disconnect();
      silentGain = null;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      stream = null;
    }
    if (audioCtx) {
      const ctx = audioCtx;
      audioCtx = null;
      if (ctx.state !== 'closed') {
        await ctx.close().catch(() => {});
      }
    }
  };

  return { start, setMuted, stop };
}
