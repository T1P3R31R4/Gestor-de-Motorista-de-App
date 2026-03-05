import { describe, expect, it } from 'vitest';

import { parseMoney } from '@/utils/parseMoney';

describe('parseMoney', () => {
  it('parses BRL formatted values', () => {
    expect(parseMoney('1.234,56')).toBe(1234.56);
    expect(parseMoney('9,9')).toBe(9.9);
  });

  it('parses dot-decimal values', () => {
    expect(parseMoney('1234.56')).toBe(1234.56);
    expect(parseMoney('42')).toBe(42);
  });

  it('sanitizes currency symbols and spaces', () => {
    expect(parseMoney(' R$ 2.500,70 ')).toBe(2500.7);
  });

  it('returns fallback for invalid or empty input', () => {
    expect(parseMoney('', 7)).toBe(7);
    expect(parseMoney(undefined, 5)).toBe(5);
    expect(parseMoney('abc', 3)).toBe(3);
  });
});
