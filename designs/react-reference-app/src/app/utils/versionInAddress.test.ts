import { describe, expect, it } from 'vitest';
import { versionNumberOf } from './versionInAddress';

describe('versionNumberOf', () => {
  it('reads a plain positive whole number', () => {
    // arrange
    const text = '7';

    // act
    const version = versionNumberOf(text);

    // assert
    expect(version).toBe(7);
  });

  it.each(['0', '-1', '1.5', '1.0', '01', '1e1', '1e0', 'abc', ' 1', '1234567', '', undefined])('reads nothing from %s', text => {
    // arrange and act
    const version = versionNumberOf(text);

    // assert
    expect(version).toBeNull();
  });
});
