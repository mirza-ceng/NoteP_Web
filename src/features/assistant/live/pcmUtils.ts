/**
 * Gemini 4 Live API için saf (DOM bağımsız) PCM dönüştürme ve örnekleme yardımcıları.
 * Giriş: 16 kHz, 16-bit signed little-endian mono PCM.
 * Çıkış: 24 kHz, 16-bit signed little-endian mono PCM.
 */

export const LIVE_INPUT_SAMPLE_RATE = 16_000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24_000;
/** 100 ms @ 16 kHz = 1600 örnek = 3200 bayt. */
export const LIVE_INPUT_CHUNK_SAMPLES = 1_600;

/**
 * Float32 örnek dizisini `inputRate` değerinden `targetRate` değerine indirger.
 * Kutu ortalamalı (box-filter) anti-aliasing kullanır.
 */
export function downsampleFloat32(
  input: Float32Array,
  inputRate: number,
  targetRate: number = LIVE_INPUT_SAMPLE_RATE,
): Float32Array {
  if (input.length === 0 || inputRate <= 0 || targetRate <= 0 || inputRate === targetRate) {
    return input;
  }

  const ratio = inputRate / targetRate;
  if (ratio < 1) {
    // Beklenmedik düşük örnekleme hızında doğrusal interpolasyon ile yükselt.
    const outLength = Math.max(1, Math.round(input.length / ratio));
    const output = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = input[idx] ?? 0;
      const b = input[Math.min(idx + 1, input.length - 1)] ?? a;
      output[i] = a + (b - a) * frac;
    }
    return output;
  }

  const outLength = Math.floor(input.length / ratio);
  if (outLength === 0) return new Float32Array(0);

  const output = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j]!;
      count += 1;
    }
    output[i] = count > 0 ? sum / count : 0;
  }
  return output;
}

/** Float32 (`-1..1`) örneklerini 16-bit signed PCM (`Int16Array`) dizisine dönüştürür. */
export function float32ToInt16Pcm(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]!));
    out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }
  return out;
}

/** `Int16Array` dizisini kesin little-endian bayt sırasıyla Base64 metnine kodlar. */
export function int16PcmToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < pcm.length; i++) {
    view.setInt16(i * 2, pcm[i]!, true);
  }

  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/** Base64 kodlu 16-bit signed little-endian PCM verisini `Float32Array` (`-1..1`) olarak çözer. */
export function base64ToFloat32Pcm(base64: string): Float32Array {
  if (!base64) return new Float32Array(0);
  const binary = atob(base64);
  const byteLength = binary.length - (binary.length % 2);
  if (byteLength <= 0) return new Float32Array(0);

  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const view = new DataView(bytes.buffer);
  const sampleCount = byteLength / 2;
  const output = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    output[i] = int16 / 0x8000;
  }
  return output;
}

/** Dalga animasyonu için `0..1` aralığında normalize RMS ses seviyesi hesaplar. */
export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i]!;
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return Math.min(1, rms * 3.5);
}
