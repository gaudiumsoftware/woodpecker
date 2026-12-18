import { describe, expect, it } from 'vitest';

import { formatDuration } from './duration';

describe('formatDuration', () => {
  it('formats seconds, minutes and hours in the short form', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(1083)).toBe('18m 03s');
    expect(formatDuration(3900)).toBe('1h 05m');
  });

  it('rounds a fractional median', () => {
    expect(formatDuration(74.5)).toBe('1m 15s');
  });

  it('gives null for a missing value', () => {
    expect(formatDuration(null)).toBeNull();
    expect(formatDuration(undefined)).toBeNull();
  });
});
