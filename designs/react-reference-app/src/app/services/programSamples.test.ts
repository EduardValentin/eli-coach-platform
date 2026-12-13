import { addDays } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { PROGRAM_SEEDS, programForSeed, seededPrograms, seedRequiresProgramReady, type SeedClient } from './programSamples';
import { SAMPLE_EXERCISES } from './exerciseSamples';
import { currentVersion, draftOf, programExerciseIds, roleForSlot, type Block, type Program, type ProgramVersion } from '../domain/program';
import { rowAtWeek } from '../domain/programProgression';
import { blockingProblems, isFilled, ruleContextFor } from '../domain/programRules';
import { slotPlanFor } from '../domain/splitTemplates';

const DAY_ONE = new Date(2026, 8, 1);
const CLIENT: SeedClient = { callId: 'call-1', dayOne: DAY_ONE, equipment: ['Dumbbells', 'Bench'] };
const exercisesById = new Map(SAMPLE_EXERCISES.map(exercise => [exercise.id, exercise]));

describe('programForSeed', () => {
  it('lists the seeds the Dev Toggle offers', () => {
    expect(PROGRAM_SEEDS).toEqual([
      'none',
      'draft',
      'published',
      'two-versions',
      'draft-reading',
      'published-reading',
      'versions-and-draft',
      'draft-off-place',
      'draft-short-block',
      'draft-after-plan',
    ]);
  });

  it('has no program for the none seed', () => {
    expect(programForSeed('none', CLIENT, SAMPLE_EXERCISES)).toBeNull();
  });

  it('seeds a version 1 draft with an exercise in every row', () => {
    const program = programForSeed('draft', CLIENT, SAMPLE_EXERCISES);

    expect(program?.callId).toBe('call-1');
    expect(program?.versions).toHaveLength(1);
    expect(program?.versions[0]).toMatchObject({ number: 1, state: 'draft', publishedAt: null });
    const rows = program?.versions[0].content.plan.blocks.flatMap(block =>
      block.sessions.flatMap(session => session.rows),
    );
    expect(rows?.every(row => row.exerciseId !== '')).toBe(true);
  });

  describe('the published-reading seed', () => {
    it('publishes the draft-reading content as version 1 on day one', () => {
      // arrange
      const draft = programForSeed('draft-reading', CLIENT, SAMPLE_EXERCISES)!;

      // act
      const published = programForSeed('published-reading', CLIENT, SAMPLE_EXERCISES)!;

      // assert
      expect(published.versions).toHaveLength(1);
      expect(published.versions[0]).toMatchObject({ number: 1, state: 'published', publishedAt: DAY_ONE });
      const { header, nutritionNotes, lifestyleNotes } = published.versions[0].content;
      expect({ header, nutritionNotes, lifestyleNotes }).toEqual({
        header: draft.versions[0].content.header,
        nutritionNotes: draft.versions[0].content.nutritionNotes,
        lifestyleNotes: draft.versions[0].content.lifestyleNotes,
      });
      expect(programExerciseIds(published)).toEqual(programExerciseIds(draft));
      expect(seedRequiresProgramReady('published-reading')).toBe(true);
    });

    it('picks no archived exercise', () => {
      // arrange
      const archivedIds = new Set(SAMPLE_EXERCISES.filter(exercise => exercise.archivedAt !== undefined).map(exercise => exercise.id));

      // act
      const ids = programExerciseIds(programForSeed('published-reading', CLIENT, SAMPLE_EXERCISES)!);

      // assert
      expect(ids.filter(id => archivedIds.has(id))).toEqual([]);
    });
  });

  describe('the draft-reading seed', () => {
    const readingBlocks = () => programForSeed('draft-reading', CLIENT, SAMPLE_EXERCISES)!.versions[0].content.plan.blocks;
    const draftBlocks = () => programForSeed('draft', CLIENT, SAMPLE_EXERCISES)!.versions[0].content.plan.blocks;

    it('is a draft version 1 that the journey does not need a published program for', () => {
      const program = programForSeed('draft-reading', CLIENT, SAMPLE_EXERCISES);

      expect(program?.versions).toHaveLength(1);
      expect(program?.versions[0]).toMatchObject({ number: 1, state: 'draft', publishedAt: null });
      expect(seedRequiresProgramReady('draft-reading')).toBe(false);
    });

    it('writes the focus, the personal note, the nutrition notes and the lifestyle notes', () => {
      const { header, nutritionNotes, lifestyleNotes } = programForSeed('draft-reading', CLIENT, SAMPLE_EXERCISES)!.versions[0].content;

      expect(header.focus).not.toBe('');
      expect(header.personalNote).not.toBe('');
      expect(nutritionNotes).toMatch(/^\*\*[^*]+\*\*/m);
      expect(lifestyleNotes).toMatch(/^—\s/m);
      expect(nutritionNotes.split('\n').some(line => !line.startsWith('**') && !line.startsWith('—'))).toBe(true);
    });

    it('gives the Foundation block a coach note, makes Hypertrophy a calibration week block and leaves Deload without exercises', () => {
      const [foundation, hypertrophy, deload] = readingBlocks();

      expect(foundation.clientNote).not.toBe('');
      expect(hypertrophy.calibrationWeek).toBe(true);
      expect(deload.sessions.every(session => session.rows.length === 0)).toBe(true);
    });

    it('empties one scheduled cardio session of Hypertrophy and keeps another with a segment', () => {
      const hypertrophy = readingBlocks()[1];
      const scheduled = hypertrophy.cardioSessions.filter(cardio =>
        Object.values(hypertrophy.calendar).some(entry => entry.kind === 'cardio' && entry.cardioId === cardio.id),
      );

      expect(scheduled.filter(cardio => cardio.segments.length === 0)).toHaveLength(1);
      expect(scheduled.filter(cardio => cardio.segments.length > 0).length).toBeGreaterThan(0);
    });

    it('has no publish refusal and no targets typed for a later week or interval segments', () => {
      const content = programForSeed('draft-reading', CLIENT, SAMPLE_EXERCISES)!.versions[0].content;
      const draft = { number: 1, state: 'draft' as const, publishedAt: null, whatChanged: '', content };
      const program = programForSeed('draft-reading', CLIENT, SAMPLE_EXERCISES)!;
      const context = ruleContextFor({ journey: null, program, draft, today: DAY_ONE, exercises: SAMPLE_EXERCISES });

      expect(blockingProblems(content, context)).toEqual([]);
      const rows = readingBlocks().flatMap(block => block.sessions.flatMap(session => session.rows));
      expect(rows.every(row => row.weekChanges === undefined)).toBe(true);
      expect(readingBlocks().flatMap(block => block.cardioSessions.flatMap(cardio => cardio.segments)).every(segment => segment.kind === 'steady')).toBe(true);
    });

    it('keeps the rest of the draft seed', () => {
      expect(readingBlocks().map(block => [block.id === '' , block.type, block.weeks])).toEqual(draftBlocks().map(block => [block.id === '', block.type, block.weeks]));
    });
  });

  it('seeds a published version 1 dated at day one', () => {
    const program = programForSeed('published', CLIENT, SAMPLE_EXERCISES);

    expect(program?.versions).toHaveLength(1);
    expect(currentVersion(program!)).toMatchObject({ number: 1, publishedAt: DAY_ONE });
  });

  it('seeds the published Hypertrophy block with a calibration week, starting main-lift weights, a typed week and a week with a top set and an extra warm-up set, and holds the last Foundation session by a custom rule', () => {
    // act
    const program = programForSeed('published', CLIENT, SAMPLE_EXERCISES);

    // assert
    const [foundation, hypertrophy] = currentVersion(program!)!.content.plan.blocks;
    expect(hypertrophy.calibrationWeek).toBe(true);
    const mainLift = hypertrophy.sessions[0].rows.find(row => row.slot === 'A')!;
    const working = mainLift.startSets.filter(set => set.kind === 'working');
    expect(mainLift.startSets.filter(set => set.kind === 'warm-up').map(set => set.start.weightKg)).toEqual([30, 45]);
    expect(working.map(set => set.start.weightKg)).toEqual([60, 60, 60, 60]);
    expect(Object.keys(mainLift.weekChanges ?? {})).toEqual(['4', '5']);
    expect(Object.values(mainLift.weekChanges?.[4]?.typed ?? {})).toEqual(working.map(() => ({ weightKg: 65 })));
    const weekFive = rowAtWeek(mainLift, 5, { block: hypertrophy, level: 'beginner' }).sets;
    expect(weekFive.filter(set => set.kind === 'warm-up')).toHaveLength(3);
    expect(weekFive.filter(set => set.kind === 'warm-up').at(-1)).toEqual({ kind: 'warm-up', reps: { min: 3, max: 3 }, weightKg: 60 });
    expect(weekFive.find(set => set.kind === 'working')).toEqual({ kind: 'working', reps: { min: 4, max: 6 }, rir: 2, weightKg: 75 });
    const heldRows = foundation.sessions.at(-1)!.rows;
    expect(heldRows.every(row => row.progression.kind === 'custom')).toBe(true);
    expect(heldRows.filter(row => row.progression.kind === 'custom' && row.progression.text !== '')).toHaveLength(2);
    expect(foundation.sessions[0].rows.every(row => row.progression.kind === 'double')).toBe(true);
  });

  it('seeds a superseded version 1, a published version 2 and a version 3 draft', () => {
    const program = programForSeed('two-versions', CLIENT, SAMPLE_EXERCISES);

    expect(program?.versions.map(version => [version.number, version.state])).toEqual([
      [1, 'superseded'],
      [2, 'published'],
      [3, 'draft'],
    ]);
    expect(currentVersion(program!)?.whatChanged).toBe(
      'Added a second lower day and raised steps to 8,000, because your technique is stable and energy is good.',
    );
    expect(currentVersion(program!)?.content.plan.blocks[0].dailySteps).toBe(8000);
    expect(draftOf(program!)?.content.plan.blocks[0].id).not.toBe(
      currentVersion(program!)?.content.plan.blocks[0].id,
    );
  });

  it('fills every slot from its plan with distinct exercises and skips a slot without a candidate', () => {
    // act
    const program = programForSeed('draft', CLIENT, SAMPLE_EXERCISES);

    // assert
    const [block] = program!.versions[0].content.plan.blocks;
    for (const session of block.sessions) {
      expect(session.rows.map(row => row.slot)).toEqual(['A', 'B', 'C', 'C', 'D']);
      expect(session.rows.slice(0, 2).map(row => exercisesById.get(row.exerciseId)?.pattern)).toEqual(
        block.sessions.indexOf(session) % 2 === 0 ? ['squat', expect.stringMatching(/hinge|lunge/)] : ['hinge', expect.stringMatching(/squat|lunge/)],
      );
      expect(new Set(session.rows.map(row => row.exerciseId)).size).toBe(session.rows.length);
      for (const row of session.rows) {
        const pattern = exercisesById.get(row.exerciseId)?.pattern;
        expect(slotPlanFor(block, session, row.slot)?.patterns).toContain(pattern);
      }
    }
  });

  it('pairs a push and a pull accessory in one superset group in every Full Body session', () => {
    // act
    const program = programForSeed('draft', CLIENT, SAMPLE_EXERCISES);

    // assert
    for (const session of program!.versions[0].content.plan.blocks[0].sessions) {
      const accessories = session.rows.filter(row => row.slot === 'C');
      expect(accessories.map(row => exercisesById.get(row.exerciseId)?.pattern)).toEqual(['horizontal-push', 'vertical-pull']);
      expect(accessories[0].supersetGroup).toBeDefined();
      expect(accessories[1].supersetGroup).toBe(accessories[0].supersetGroup);
      expect(session.rows.filter(row => row.slot !== 'C').every(row => row.supersetGroup === undefined)).toBe(true);
    }
  });

  it('seeds a single accessory without a superset when the library has no pull', () => {
    // arrange
    const pulls = ['horizontal-pull', 'vertical-pull'];
    const library = SAMPLE_EXERCISES.filter(exercise => !pulls.includes(exercise.pattern ?? ''));

    // act
    const program = programForSeed('draft', CLIENT, library);

    // assert
    const [session] = program!.versions[0].content.plan.blocks[0].sessions;
    const accessories = session.rows.filter(row => row.slot === 'C');
    expect(accessories).toHaveLength(1);
    expect(accessories[0].supersetGroup).toBeUndefined();
  });

  it('opens every seeded session with one set of a mobility exercise measured its own way and leaves the cool-down off', () => {
    // act
    const program = programForSeed('two-versions', CLIENT, SAMPLE_EXERCISES);

    // assert
    const sessions = program!.versions.flatMap(version => version.content.plan.blocks.flatMap(block => block.sessions));
    for (const session of sessions) {
      expect(session.warmUp.items).toEqual([{ id: expect.any(String), exerciseId: expect.any(String), sets: 1, reps: { min: 10, max: 10 } }]);
      expect(exercisesById.get(session.warmUp.items[0].exerciseId)?.type).toBe('mobility');
      expect(session.coolDown).toEqual({ enabled: false, items: [] });
    }
  });

  it('gives every seeded block as many training days as sessions', () => {
    // act
    const program = programForSeed('draft', CLIENT, SAMPLE_EXERCISES);

    // assert
    for (const block of program!.versions[0].content.plan.blocks) expect(block.trainingDays).toBe(block.sessions.length);
  });

  it('prefers the exercise whose role matches the slot', () => {
    // act
    const program = programForSeed('draft', CLIENT, SAMPLE_EXERCISES);

    // assert
    const [session] = program!.versions[0].content.plan.blocks[0].sessions;
    const main = session.rows.find(row => row.slot === 'A');
    expect(exercisesById.get(main!.exerciseId)?.role).toBe(roleForSlot('A'));
  });

  it('stores the onboarding goal', () => {
    // act
    const program = programForSeed('draft', CLIENT, SAMPLE_EXERCISES);

    // assert
    expect(program).toMatchObject({ goal: 'Lose fat' });
  });

  it('opens every main compound row with two warm-up sets', () => {
    // act
    const program = programForSeed('draft', CLIENT, SAMPLE_EXERCISES);

    // assert
    const [session] = program!.versions[0].content.plan.blocks[0].sessions;
    const main = session.rows.find(row => row.slot === 'A');
    expect(main!.startSets.filter(set => set.kind === 'warm-up').map(set => set.start.reps.min)).toEqual([8, 5]);
    expect(main!.startSets.slice(0, 2).map(set => set.kind)).toEqual(['warm-up', 'warm-up']);
  });

  it('seeds easy cardio on a library cardio exercise', () => {
    // act
    const program = programForSeed('draft', CLIENT, SAMPLE_EXERCISES);

    // assert
    const [cardio] = program!.versions[0].content.plan.blocks[0].cardioSessions;
    expect(cardio.name).toBe('Easy cardio');
    expect(cardio.segments[0]).toMatchObject({ kind: 'steady' });
    const [segment] = cardio.segments;
    expect(segment.kind === 'steady' && exercisesById.get(segment.exerciseId)?.type).toBe('cardio');
  });

  it('makes one cardio day intervals in the two-versions seed', () => {
    // act
    const program = programForSeed('two-versions', CLIENT, SAMPLE_EXERCISES);

    // assert
    const names = currentVersion(program!)?.content.plan.blocks[0].cardioSessions.map(cardio => cardio.name);
    expect(names?.filter(name => name === 'Intervals')).toHaveLength(1);
  });
});

const LATER_VERSION_SEEDS = ['versions-and-draft', 'draft-off-place', 'draft-short-block', 'draft-after-plan'] as const;
const FIVE_WEEKS_IN = addDays(DAY_ONE, 35);

function seeded(seed: (typeof LATER_VERSION_SEEDS)[number]): Program {
  return programForSeed(seed, CLIENT, SAMPLE_EXERCISES)!;
}

function hypertrophyOf(blocks: readonly Block[]): Block {
  return blocks.find(block => block.type === 'hypertrophy')!;
}

function blocksOfVersion(program: Program, number: number): Block[] {
  return program.versions.find(version => version.number === number)!.content.plan.blocks;
}

function publishRefusals(published: ProgramVersion | null, candidate: ProgramVersion, publishDay: Date) {
  const program = programForSeed('published-reading', CLIENT, SAMPLE_EXERCISES)!;
  const versions = published ? [{ ...published, state: 'published' as const }, candidate] : [candidate];
  const context = ruleContextFor({ journey: null, program: { ...program, versions }, draft: candidate, today: publishDay, exercises: SAMPLE_EXERCISES });
  return blockingProblems(candidate.content, { ...context, dayOne: published ? DAY_ONE : null });
}

function asDraft(version: ProgramVersion): ProgramVersion {
  return { ...version, state: 'draft', publishedAt: null };
}

describe('the seeds of a plan under way', () => {
  it.each([
    ['versions-and-draft', [[1, 'superseded'], [2, 'published'], [3, 'draft']]],
    ['draft-off-place', [[1, 'published'], [2, 'draft']]],
    ['draft-short-block', [[1, 'published'], [2, 'draft']]],
    ['draft-after-plan', [[1, 'published'], [2, 'draft']]],
  ] as const)('numbers the versions of %s with their states', (seed, expected) => {
    // act
    const program = seeded(seed);

    // assert
    expect(program.versions.map(version => [version.number, version.state])).toEqual(expected);
    expect(program.versions[0].publishedAt).toEqual(DAY_ONE);
    expect(draftOf(program)?.publishedAt).toBeNull();
  });

  it.each(LATER_VERSION_SEEDS)('carries no change note in %s', seed => {
    // act
    const notes = seeded(seed).versions.map(version => version.whatChanged);

    // assert
    expect(notes.every(note => note === '')).toBe(true);
  });

  it.each(LATER_VERSION_SEEDS)('fills Hypertrophy in every published version of %s', seed => {
    // act
    const published = seeded(seed).versions.filter(version => version.state !== 'draft');

    // assert
    expect(published.map(version => isFilled(hypertrophyOf(version.content.plan.blocks)))).toEqual(published.map(() => true));
  });

  it.each(LATER_VERSION_SEEDS)('publishes version 1 of %s without a refusal on day one', seed => {
    // arrange
    const [first] = seeded(seed).versions;

    // act
    const refusals = publishRefusals(null, asDraft(first), DAY_ONE);

    // assert
    expect(refusals).toEqual([]);
  });

  it('publishes version 2 of versions-and-draft without a refusal while she is in Hypertrophy, as the same content as version 1', () => {
    // arrange
    const program = seeded('versions-and-draft');
    const [first, second] = program.versions;

    // act
    const refusals = publishRefusals(first, asDraft(second), FIVE_WEEKS_IN);

    // assert
    expect(refusals).toEqual([]);
    expect(second.content).toEqual(first.content);
    expect(draftOf(program)!.content).toEqual(second.content);
  });

  it('holds Foundation at 6 weeks and drops the block of Hypertrophy’s origin in the draft of draft-off-place', () => {
    // act
    const program = seeded('draft-off-place');

    // assert
    const published = blocksOfVersion(program, 1);
    const draft = blocksOfVersion(program, 2);
    const hypertrophyOrigin = hypertrophyOf(published).originId;
    expect(draft.map(block => [block.type, block.weeks])).toEqual([['foundation', 6], ['deload', 1]]);
    expect(draft.some(block => block.originId === hypertrophyOrigin)).toBe(false);
    expect(draft[0]).toEqual({ ...published[0], weeks: 6 });
    expect(draft[1]).toEqual(published[2]);
  });

  it('holds the block of Hypertrophy’s origin at 1 week in the draft of draft-short-block', () => {
    // act
    const program = seeded('draft-short-block');

    // assert
    const published = blocksOfVersion(program, 1);
    const draft = blocksOfVersion(program, 2);
    expect(draft.map(block => block.originId)).toEqual(published.map(block => block.originId));
    expect(draft[1]).toEqual({ ...published[1], weeks: 1 });
    expect([draft[0], draft[2]]).toEqual([published[0], published[2]]);
  });

  it('adds a 4-week block last, with an origin no published block has, in the draft of draft-after-plan', () => {
    // act
    const program = seeded('draft-after-plan');

    // assert
    const published = blocksOfVersion(program, 1);
    const draft = blocksOfVersion(program, 2);
    expect(draft).toHaveLength(4);
    expect(draft.slice(0, 3)).toEqual(published);
    expect(draft[3].weeks).toBe(4);
    expect(published.map(block => block.originId)).not.toContain(draft[3].originId);
  });

  it('keeps the empty cardio day of Hypertrophy in published-reading', () => {
    // act
    const program = programForSeed('published-reading', CLIENT, SAMPLE_EXERCISES)!;

    // assert
    expect(isFilled(hypertrophyOf(currentVersion(program)!.content.plan.blocks))).toBe(false);
  });
});

describe('seededPrograms', () => {
  const clients = { demo: CLIENT, awaitingReview: { ...CLIENT, callId: 'call-2' } };

  it('seeds the demo client alone, adding the reference client only for two versions', () => {
    // act
    const published = seededPrograms('published', clients, SAMPLE_EXERCISES);
    const twoVersions = seededPrograms('two-versions', clients, SAMPLE_EXERCISES);
    const none = seededPrograms('none', clients, SAMPLE_EXERCISES);

    // assert
    expect(Object.keys(published)).toEqual(['call-1']);
    expect(Object.keys(twoVersions)).toEqual(['call-1', 'call-2']);
    expect(twoVersions['call-2'].versions.map(version => version.state)).toEqual(['published']);
    expect(none).toEqual({});
  });

  it('needs a program-ready journey for every seed with a published version', () => {
    // act
    const needs = PROGRAM_SEEDS.filter(seedRequiresProgramReady);

    // assert
    expect(needs).toEqual(['published', 'two-versions', 'published-reading', 'versions-and-draft', 'draft-off-place', 'draft-short-block', 'draft-after-plan']);
  });
});
