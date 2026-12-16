import { describe, expect, it } from 'vitest';
import type { Exercise } from '../context/TrainingContext';
import { SAMPLE_EXERCISES } from '../services/exerciseSamples';
import { programForSeed } from '../services/programSamples';
import { exerciseGuide } from './exerciseGuide';
import type { Program, ProgramVersion, VersionState } from './program';

const ARCHIVED = SAMPLE_EXERCISES.find(exercise => exercise.archivedAt !== undefined) as Exercise;
const [SESSION_EXERCISE, ARCHIVED_SWAP, OTHER_SWAP, WARM_UP, COOL_DOWN, CARDIO, DROPPED, UNUSED] = SAMPLE_EXERCISES.filter(
  exercise => exercise.archivedAt === undefined,
).slice(0, 8);
const ARCHIVED_SWAP_ID = ARCHIVED.id;

function baseVersion(): ProgramVersion {
  const program = programForSeed('published', { callId: 'call', dayOne: new Date(2026, 8, 16), equipment: [] }, SAMPLE_EXERCISES);
  const version = program?.versions[0];
  if (!version) throw new Error('seed missing');
  return structuredClone(version);
}

type Use = { sessionExercise?: string; swaps?: string[]; warmUp?: string; coolDown?: string; cardio?: string };

function versionUsing(number: number, state: VersionState, use: Use): ProgramVersion {
  const version = baseVersion();
  const block = version.content.plan.blocks[0];
  const session = block.sessions[0];
  const row = session.rows[0];
  Object.assign(row, { exerciseId: use.sessionExercise ?? UNUSED.id, substitutions: use.swaps ?? [], cues: '' });
  session.rows = [row];
  session.warmUp.items = use.warmUp ? [{ id: 'w', exerciseId: use.warmUp, sets: 1, seconds: 30 }] : [];
  session.coolDown = { enabled: use.coolDown !== undefined, items: use.coolDown ? [{ id: 'c', exerciseId: use.coolDown, seconds: 30 }] : [] };
  block.sessions = [session];
  version.content.plan.blocks = [block];
  block.cardioSessions = use.cardio
    ? [{ id: 'cardio', originId: 'cardio', name: 'Cardio', segments: [{ id: 's', kind: 'steady', exerciseId: use.cardio, minutes: 10, intensity: 'easy' }] }]
    : [];
  return { ...version, number, state };
}

function programOf(...versions: ProgramVersion[]): Program {
  const program = programForSeed('published', { callId: 'call', dayOne: new Date(2026, 8, 16), equipment: [] }, SAMPLE_EXERCISES);
  if (!program) throw new Error('seed missing');
  return { ...program, versions };
}

const PUBLISHED = versionUsing(2, 'published', { sessionExercise: SESSION_EXERCISE.id, swaps: [ARCHIVED_SWAP_ID, OTHER_SWAP.id] });

describe('exerciseGuide', () => {
  it('uses the coach cues and swaps from her program, each swap once', () => {
    // arrange
    const version = versionUsing(1, 'published', { sessionExercise: SESSION_EXERCISE.id, swaps: [OTHER_SWAP.id, OTHER_SWAP.id] });
    version.content.plan.blocks[0].sessions[0].rows[0].cues = 'Brace first';

    // act
    const guide = exerciseGuide({ exerciseId: SESSION_EXERCISE.id, library: SAMPLE_EXERCISES, program: programOf(version) });

    // assert
    expect(guide?.cues).toEqual(['Brace first']);
    expect(guide?.swaps.map(swap => swap.id)).toEqual([OTHER_SWAP.id]);
  });

  it('keeps an archived swap among the swaps, in stored order', () => {
    // arrange
    const program = programOf(PUBLISHED);

    // act
    const guide = exerciseGuide({ exerciseId: SESSION_EXERCISE.id, library: SAMPLE_EXERCISES, program });

    // assert
    expect(guide?.swaps.map(swap => swap.id)).toEqual([ARCHIVED_SWAP_ID, OTHER_SWAP.id]);
  });

  it('gives an archived exercise its guide', () => {
    // arrange
    const program = programOf(versionUsing(1, 'published', { sessionExercise: ARCHIVED.id }));

    // act
    const guide = exerciseGuide({ exerciseId: ARCHIVED.id, library: SAMPLE_EXERCISES, program });

    // assert
    expect(guide?.exercise.id).toBe(ARCHIVED.id);
  });

  it.each([
    ['a session exercise', { sessionExercise: WARM_UP.id }, WARM_UP.id],
    ['a swap', { swaps: [WARM_UP.id] }, WARM_UP.id],
    ['a warm-up exercise', { warmUp: WARM_UP.id }, WARM_UP.id],
    ['a cool-down exercise', { coolDown: COOL_DOWN.id }, COOL_DOWN.id],
    ['a cardio segment exercise', { cardio: CARDIO.id }, CARDIO.id],
  ])('opens for an exercise her published version uses as %s', (_, use, exerciseId) => {
    // arrange
    const program = programOf(versionUsing(1, 'published', use));

    // act
    const guide = exerciseGuide({ exerciseId, library: SAMPLE_EXERCISES, program });

    // assert
    expect(guide).not.toBeNull();
  });

  it('opens for an exercise only a superseded version uses, with the library cues and no swaps', () => {
    // arrange
    const superseded = versionUsing(1, 'superseded', { sessionExercise: DROPPED.id, swaps: [OTHER_SWAP.id] });
    const program = programOf(PUBLISHED, superseded);

    // act
    const guide = exerciseGuide({ exerciseId: DROPPED.id, library: SAMPLE_EXERCISES, program });

    // assert
    expect(guide).toEqual({ exercise: DROPPED, cues: [DROPPED.cues], swaps: [] });
  });

  it.each([
    ['no version of hers uses', programOf(PUBLISHED)],
    ['only her draft uses', programOf(PUBLISHED, versionUsing(3, 'draft', { sessionExercise: DROPPED.id }))],
  ])('answers null for a library exercise %s', (_, program) => {
    // arrange
    // act
    const guide = exerciseGuide({ exerciseId: DROPPED.id, library: SAMPLE_EXERCISES, program });

    // assert
    expect(guide).toBeNull();
  });

  it('answers null for an id the library does not have', () => {
    // arrange
    const program = programOf(PUBLISHED);

    // act
    const guide = exerciseGuide({ exerciseId: 'not-an-exercise', library: SAMPLE_EXERCISES, program });

    // assert
    expect(guide).toBeNull();
  });

  it('answers null without a program', () => {
    // arrange
    // act
    const guide = exerciseGuide({ exerciseId: SESSION_EXERCISE.id, library: SAMPLE_EXERCISES, program: undefined });

    // assert
    expect(guide).toBeNull();
  });
});
