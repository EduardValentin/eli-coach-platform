import { describe, it, expect } from 'vitest';
import { versionNumberOf } from './versionInAddress';

describe('versionNumberOf', () => {
  it('reads a plain positive whole number', () => {
    expect(versionNumberOf('7')).toBe(7);
  });
  it.each(['0', '-1', '1.5', '1.0', '01', '1e1', '1e0', 'abc', ' 1', '1234567', '', undefined])('reads nothing from %s', text => {
    expect(versionNumberOf(text)).toBeNull();
  });
});
