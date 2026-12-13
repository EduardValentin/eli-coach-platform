import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Block } from '../domain/program';
import {
  DRAFT_SAVE_LATENCY_MS,
  PROGRAM_WRITE_LATENCY_MS,
  discardThroughServer,
  publishThroughServer,
  saveDraftThroughServer,
  writeProgramThroughServer,
} from './programWriteService';

const today = new Date(2026, 11, 4, 12);
const blocks = [{ id: 'b1', type: 'foundation', weeks: 4 }, { id: 'b2', type: 'hypertrophy', weeks: 6 }] as Block[];

describe('writing a program through the mocked server', () => {
  it('writes when the server answers', () => {
    // arrange
    const write = vi.fn(() => 'written');

    // act
    const result = writeProgramThroughServer('works', write);

    // assert
    expect(result).toBe('written');
    expect(write).toHaveBeenCalledOnce();
  });

  it('writes nothing and throws when the server fails', () => {
    // arrange
    const write = vi.fn();

    // act
    const attempt = () => writeProgramThroughServer('fails', write);

    // assert
    expect(attempt).toThrow();
    expect(write).not.toHaveBeenCalled();
  });

  it.each(['refuses-publish', 'changed-elsewhere'] as const)('writes a program it does not concern as it works when the server %s', outcome => {
    // arrange
    const write = vi.fn(() => 'written');

    // act
    const result = writeProgramThroughServer(outcome, write);

    // assert
    expect(result).toBe('written');
  });
});

describe('publishing through the mocked server', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('publishes once the server has answered', async () => {
    // arrange
    const publish = vi.fn(() => 'version 1');
    const pending = publishThroughServer('works', { blocks, today, publish });
    await vi.advanceTimersByTimeAsync(PROGRAM_WRITE_LATENCY_MS - 1);
    expect(publish).not.toHaveBeenCalled();

    // act
    await vi.advanceTimersByTimeAsync(1);

    // assert
    await expect(pending).resolves.toEqual({ kind: 'published', published: 'version 1' });
  });

  it('publishes nothing and fails when the server does not answer', async () => {
    // arrange
    const publish = vi.fn();
    const failure = expect(publishThroughServer('fails', { blocks, today, publish })).rejects.toThrow();

    // act
    await vi.advanceTimersByTimeAsync(PROGRAM_WRITE_LATENCY_MS);

    // assert
    await failure;
    expect(publish).not.toHaveBeenCalled();
  });

  it('publishes nothing and returns one refusal that opens a block and one that does not', async () => {
    // arrange
    const publish = vi.fn();
    const pending = publishThroughServer('refuses-publish', { blocks, today, publish });

    // act
    await vi.advanceTimersByTimeAsync(PROGRAM_WRITE_LATENCY_MS);

    // assert
    await expect(pending).resolves.toEqual({
      kind: 'refused',
      refusals: [
        { code: 'empty-cardio-day', blockId: 'b1', detail: 'Foundation block 1' },
        { code: 'start-date-not-reached', detail: '5 December' },
      ],
      now: today,
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it('reads a later draft on the day the next published block starts and refuses what has started by then', async () => {
    // arrange
    const publish = vi.fn();
    const dayOne = new Date(2026, 11, 4);
    const published = [
      { ...blocks[0], id: 'p1', originId: 'o1', weeks: 4 },
      { ...blocks[0], id: 'p2', originId: 'o2', type: 'hypertrophy' as const, weeks: 6 },
    ];
    const pending = publishThroughServer('refuses-publish', {
      blocks: [published[0]],
      today: new Date(2026, 11, 20),
      published: { blocks: published, dayOne },
      publish,
    });

    // act
    await vi.advanceTimersByTimeAsync(PROGRAM_WRITE_LATENCY_MS);

    // assert
    await expect(pending).resolves.toEqual({
      kind: 'refused',
      refusals: [{ code: 'started-block-missing', blockId: 'p2', block: 'Hypertrophy', detail: '2' }],
      now: new Date(2027, 0, 1),
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it('publishes nothing and answers changed elsewhere when the draft was saved from another place', async () => {
    // arrange
    const publish = vi.fn();
    const pending = publishThroughServer('changed-elsewhere', { blocks, today, publish });

    // act
    await vi.advanceTimersByTimeAsync(PROGRAM_WRITE_LATENCY_MS);

    // assert
    await expect(pending).resolves.toEqual({ kind: 'changed-elsewhere' });
    expect(publish).not.toHaveBeenCalled();
  });
});

describe('discarding through the mocked server', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(['works', 'refuses-publish'] as const)('discards once the server has answered when it %s', async outcome => {
    // arrange
    const discard = vi.fn();
    const pending = discardThroughServer(outcome, discard);

    // act
    await vi.advanceTimersByTimeAsync(PROGRAM_WRITE_LATENCY_MS);

    // assert
    await expect(pending).resolves.toBe('discarded');
    expect(discard).toHaveBeenCalledOnce();
  });

  it('discards nothing and fails when the server does not answer', async () => {
    // arrange
    const discard = vi.fn();
    const failure = expect(discardThroughServer('fails', discard)).rejects.toThrow();

    // act
    await vi.advanceTimersByTimeAsync(PROGRAM_WRITE_LATENCY_MS);

    // assert
    await failure;
    expect(discard).not.toHaveBeenCalled();
  });

  it('discards nothing and answers changed elsewhere when version 1 was published from another place', async () => {
    // arrange
    const discard = vi.fn();
    const pending = discardThroughServer('changed-elsewhere', discard);

    // act
    await vi.advanceTimersByTimeAsync(PROGRAM_WRITE_LATENCY_MS);

    // assert
    await expect(pending).resolves.toBe('changed-elsewhere');
    expect(discard).not.toHaveBeenCalled();
  });
});

describe('saving a draft through the mocked server', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the draft and answers saved once the server has answered', async () => {
    // arrange
    const write = vi.fn();
    const pending = saveDraftThroughServer('works', write);
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_LATENCY_MS - 1);
    expect(write).not.toHaveBeenCalled();

    // act
    await vi.advanceTimersByTimeAsync(1);

    // assert
    await expect(pending).resolves.toBe('saved');
    expect(write).toHaveBeenCalledOnce();
  });

  it('writes nothing and fails when the server does not answer', async () => {
    // arrange
    const write = vi.fn();
    const failure = expect(saveDraftThroughServer('fails', write)).rejects.toThrow();

    // act
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_LATENCY_MS);

    // assert
    await failure;
    expect(write).not.toHaveBeenCalled();
  });

  it('writes nothing and answers changed elsewhere when a newer draft was saved from another place', async () => {
    // arrange
    const write = vi.fn();
    const pending = saveDraftThroughServer('stale', write);

    // act
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_LATENCY_MS);

    // assert
    await expect(pending).resolves.toBe('changed-elsewhere');
    expect(write).not.toHaveBeenCalled();
  });
});
