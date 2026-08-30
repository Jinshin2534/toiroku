import { describe, it, expect } from 'vitest';
import { makeWavBytes } from './wav.js';

function str(bytes, off, len) {
  return String.fromCharCode(...bytes.slice(off, off + len));
}

describe('makeWavBytes', () => {
  it('RIFF/WAVE ヘッダを持つ', () => {
    const b = makeWavBytes({ seconds: 0.5, sampleRate: 8000 });
    expect(str(b, 0, 4)).toBe('RIFF');
    expect(str(b, 8, 4)).toBe('WAVE');
    expect(str(b, 12, 4)).toBe('fmt ');
    expect(str(b, 36, 4)).toBe('data');
  });

  it('長さが 44 + 秒×サンプルレート×2 バイトになる', () => {
    const b = makeWavBytes({ seconds: 2, sampleRate: 8000 });
    expect(b.length).toBe(44 + 2 * 8000 * 2);
  });

  it('data チャンクサイズがヘッダと一致する', () => {
    const b = makeWavBytes({ seconds: 1, sampleRate: 4000 });
    const view = new DataView(b.buffer);
    expect(view.getUint32(40, true)).toBe(b.length - 44);
    expect(view.getUint32(4, true)).toBe(b.length - 8);
    expect(view.getUint32(24, true)).toBe(4000);
  });

  it('無音ではない(振幅がある)', () => {
    const b = makeWavBytes({ seconds: 0.1, freq: 440, sampleRate: 8000 });
    const view = new DataView(b.buffer);
    let max = 0;
    for (let i = 44; i < b.length; i += 2) max = Math.max(max, Math.abs(view.getInt16(i, true)));
    expect(max).toBeGreaterThan(1000);
  });
});
