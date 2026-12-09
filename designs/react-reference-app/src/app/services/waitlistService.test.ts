import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmWaitlistEmail,
  resolveWaitlistConfirmation,
  submitWaitlistEmail,
  WaitlistError,
} from './waitlistService';

describe('submitWaitlistEmail', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the same generic success for a new email and its duplicate', async () => {
    // arrange
    const newSubmission = submitWaitlistEmail('  woman@example.com  ');
    await vi.advanceTimersByTimeAsync(1200);
    const newResult = await newSubmission;

    // act
    const duplicateSubmission = submitWaitlistEmail('WOMAN@EXAMPLE.COM');
    await vi.advanceTimersByTimeAsync(1200);
    const duplicateResult = await duplicateSubmission;

    // assert
    expect(newResult).toEqual({ success: true });
    expect(duplicateResult).toEqual({ success: true });
  });

  it('keeps invalid email addresses as real failures', async () => {
    // arrange
    const submission = submitWaitlistEmail('not-an-email');
    const isDomainError = expect(submission).rejects.toBeInstanceOf(WaitlistError);
    const carriesCode = expect(submission).rejects.toMatchObject({
      code: 'INVALID_EMAIL',
    });

    // act
    await vi.advanceTimersByTimeAsync(1200);

    // assert
    await isDomainError;
    await carriesCode;
  });

  it('keeps simulated server errors as real failures', async () => {
    // arrange
    const submission = submitWaitlistEmail('servererror');
    const isDomainError = expect(submission).rejects.toBeInstanceOf(WaitlistError);
    const carriesCode = expect(submission).rejects.toMatchObject({
      code: 'SERVER_ERROR',
    });

    // act
    await vi.advanceTimersByTimeAsync(1200);

    // assert
    await isDomainError;
    await carriesCode;
  });
});

describe('waitlist confirmation link', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function settled<T>(pending: Promise<T>): Promise<T> {
    await vi.advanceTimersByTimeAsync(2000);
    return pending;
  }

  it.each([
    ['fresh', 'ready'],
    ['confirmed-reserved', 'reserved'],
    ['confirmed-regular', 'regular'],
    ['invalid', 'invalid'],
  ] as const)('opens a %s link as %s', async (linkState, expected) => {
    // arrange
    const token = `open-${linkState}`;

    // act
    const resolved = await settled(resolveWaitlistConfirmation(token, linkState));

    // assert
    expect(resolved).toBe(expected);
  });

  it('fails on opening when the link is set to fail', async () => {
    // arrange
    const opening = resolveWaitlistConfirmation('open-fails', 'opening-fails');
    const rejected = expect(opening).rejects.toMatchObject({ code: 'SERVER_ERROR' });

    // act
    await vi.advanceTimersByTimeAsync(2000);

    // assert
    await rejected;
  });

  it('takes a spot when a press finds places left', async () => {
    // arrange
    const conditions = { pressOutcome: 'follows-places', placesRemaining: 3 } as const;

    // act
    const press = await settled(confirmWaitlistEmail('press-places', conditions));

    // assert
    expect(press).toEqual({ outcome: 'reserved', tookSpot: true });
  });

  it('confirms at regular pricing when a press finds no places left', async () => {
    // arrange
    const conditions = { pressOutcome: 'follows-places', placesRemaining: 0 } as const;

    // act
    const press = await settled(confirmWaitlistEmail('press-none', conditions));

    // assert
    expect(press).toEqual({ outcome: 'regular', tookSpot: false });
  });

  it('answers a replaced link as not valid', async () => {
    // arrange
    const conditions = { pressOutcome: 'link-replaced', placesRemaining: 3 } as const;

    // act
    const press = await settled(confirmWaitlistEmail('press-replaced', conditions));

    // assert
    expect(press).toEqual({ outcome: 'invalid', tookSpot: false });
  });

  it('fails a press that is set to fail and leaves the link unconfirmed', async () => {
    // arrange
    const failing = confirmWaitlistEmail('press-fails', {
      pressOutcome: 'fails',
      placesRemaining: 3,
    });
    const rejected = expect(failing).rejects.toMatchObject({ code: 'SERVER_ERROR' });
    await vi.advanceTimersByTimeAsync(2000);
    await rejected;

    // act
    const retry = await settled(
      confirmWaitlistEmail('press-fails', { pressOutcome: 'follows-places', placesRemaining: 3 }),
    );

    // assert
    expect(retry).toEqual({ outcome: 'reserved', tookSpot: true });
  });

  it('answers a second press with the first outcome and takes no further spot', async () => {
    // arrange
    const token = 'press-twice';
    await settled(
      confirmWaitlistEmail(token, { pressOutcome: 'follows-places', placesRemaining: 3 }),
    );

    // act
    const second = await settled(
      confirmWaitlistEmail(token, { pressOutcome: 'follows-places', placesRemaining: 2 }),
    );

    // assert
    expect(second).toEqual({ outcome: 'reserved', tookSpot: false });
  });

  it('shows the confirmed outcome directly when a confirmed link is opened again', async () => {
    // arrange
    const token = 'open-after-press';
    await settled(
      confirmWaitlistEmail(token, { pressOutcome: 'follows-places', placesRemaining: 0 }),
    );

    // act
    const resolved = await settled(resolveWaitlistConfirmation(token, 'fresh'));

    // assert
    expect(resolved).toBe('regular');
  });
});
