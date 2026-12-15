import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SIMULATED_LATENCY_MS } from './assessmentCallService';
import { listPromoSignups } from './promoSignupService';
import { SAMPLE_PROMO_SIGNUPS } from './promoSignupSamples';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('listPromoSignups', () => {
  it('resolves the twelve samples, newest first, when seeded', async () => {
    // arrange
    const listing = listPromoSignups('seeded');

    // act
    await vi.advanceTimersByTimeAsync(SIMULATED_LATENCY_MS);
    const signups = await listing;

    // assert
    expect(signups).toEqual(SAMPLE_PROMO_SIGNUPS);
    expect(signups).toHaveLength(12);
    expect(signups.map((signup) => signup.signedUpAt)).toEqual(
      signups.map((signup) => signup.signedUpAt).sort().reverse(),
    );
  });

  it('resolves nothing when empty', async () => {
    // arrange
    const listing = listPromoSignups('empty');

    // act
    await vi.advanceTimersByTimeAsync(SIMULATED_LATENCY_MS);

    // assert
    await expect(listing).resolves.toEqual([]);
  });

  it('rejects when unavailable', async () => {
    // arrange
    const listing = listPromoSignups('unavailable');
    const outcome = expect(listing).rejects.toThrow();

    // act
    await vi.advanceTimersByTimeAsync(SIMULATED_LATENCY_MS);

    // assert
    await outcome;
  });
});
