import { describe, expect, it } from 'vitest';
import {
  base64ToFloat32Pcm,
  computeRmsLevel,
  downsampleFloat32,
  float32ToInt16Pcm,
  int16PcmToBase64,
} from './pcmUtils';

describe('pcmUtils', () => {
  it('48 kHz sinyali 16 kHz değerine 1/3 uzunlukla doğru indirger', () => {
    const input = new Float32Array(4800);
    for (let i = 0; i < input.length; i++) {
      input[i] = 0.5;
    }

    const downsampled = downsampleFloat32(input, 48_000, 16_000);
    expect(downsampled.length).toBe(1600);
    expect(downsampled[0]).toBeCloseTo(0.5, 4);
    expect(downsampled[1599]).toBeCloseTo(0.5, 4);
  });

  it('aynı örnekleme hızında diziyi gereksiz yere kopyalamaz', () => {
    const input = new Float32Array([0.1, -0.2, 0.3]);
    expect(downsampleFloat32(input, 16_000, 16_000)).toBe(input);
  });

  it('Float32 -> Int16 LE -> Base64 -> Float32 gidiş-dönüşünü ve kırpmayı korur', () => {
    const original = new Float32Array([-1.5, -1, -0.5, 0, 0.5, 1, 1.5]);
    const int16 = float32ToInt16Pcm(original);
    expect(int16[0]).toBe(-32768);
    expect(int16[1]).toBe(-32768);
    expect(int16[3]).toBe(0);
    expect(int16[5]).toBe(32767);
    expect(int16[6]).toBe(32767);

    const base64 = int16PcmToBase64(int16);
    const decoded = base64ToFloat32Pcm(base64);
    expect(decoded.length).toBe(original.length);
    expect(decoded[0]).toBeCloseTo(-1, 3);
    expect(decoded[2]).toBeCloseTo(-0.5, 3);
    expect(decoded[3]).toBeCloseTo(0, 4);
    expect(decoded[4]).toBeCloseTo(0.5, 3);
    expect(decoded[5]).toBeCloseTo(1, 3);
  });

  it('RMS ses seviyesini 0..1 arasında hesaplar', () => {
    expect(computeRmsLevel(new Float32Array(0))).toBe(0);
    expect(computeRmsLevel(new Float32Array([0, 0, 0]))).toBe(0);
    expect(computeRmsLevel(new Float32Array([1, -1, 1, -1]))).toBe(1);
    const low = computeRmsLevel(new Float32Array([0.1, -0.1, 0.1, -0.1]));
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(1);
  });
});
