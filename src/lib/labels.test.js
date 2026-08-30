import { describe, it, expect } from 'vitest';
import { LABELS, labelById, DEFAULT_LABEL } from './labels.js';

describe('labels', () => {
  it('6種類あり id が一意', () => {
    expect(LABELS).toHaveLength(6);
    expect(new Set(LABELS.map((l) => l.id)).size).toBe(6);
  });

  it('全ラベルに表示文字と色がある', () => {
    for (const l of LABELS) {
      expect(l.text.length).toBeGreaterThan(0);
      expect(l.color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('labelById と DEFAULT_LABEL', () => {
    expect(labelById('naze').text).toBe('なぜ？');
    expect(labelById('zzz')).toBeNull();
    expect(labelById(DEFAULT_LABEL)).not.toBeNull();
  });
});
