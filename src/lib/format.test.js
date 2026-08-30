import { describe, it, expect } from 'vitest';
import { formatDuration, formatStamp, defaultTitle } from './format.js';

describe('formatDuration', () => {
  it('秒を m:ss にする', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(7.3)).toBe('0:07');
    expect(formatDuration(59.6)).toBe('1:00');
    expect(formatDuration(61)).toBe('1:01');
    expect(formatDuration(600)).toBe('10:00');
  });

  it('不正値は 0:00', () => {
    expect(formatDuration(NaN)).toBe('0:00');
    expect(formatDuration(-5)).toBe('0:00');
    expect(formatDuration(Infinity)).toBe('0:00');
  });
});

describe('formatStamp', () => {
  it('月/日 時:分 にする', () => {
    const ts = new Date(2026, 7, 31, 9, 5).getTime();
    expect(formatStamp(ts)).toBe('8/31 9:05');
  });
});

describe('defaultTitle', () => {
  it('日付から仮タイトルを作る', () => {
    const ts = new Date(2026, 7, 31, 9, 5).getTime();
    expect(defaultTitle(ts)).toBe('8/31の問い');
  });
});
