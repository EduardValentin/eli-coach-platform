import { addDays } from 'date-fns';
import { describe, expect, it } from 'vitest';
import type { Exercise } from '../context/TrainingContext';
import { exercise as fixtureExercise, row as fixtureRow, session as fixtureSession } from '../../test/programFixtures';
import type { Block, BlockType, CalendarEntry, CardioSegment, Row, Session, Slot, Weekday } from './program';
import { cardioPreset, type CardioPresetKind } from './programCardio';
import {
  blockingMessage,
  blockingProblems,
  blockingSecondLine,
  isFilled,
  missingBlockLine,
  placeRefusals,
  refusesDeload,
  restoredBlocks,
  ruleContextFor,
  sequenceProblems,
  warningMessage,
  warnings,
  weeksFloor,
  type RuleContext,
} from './programRules';
import type { ClientJourney } from './journey';
import type { Program, ProgramVersion } from './program';

const publishDay = new Date(2026, 9, 20);

const exercise = (id: string, primaryMuscles: Exercise['primaryMuscles'], role?: Exercise['role'], pattern?: Exercise['pattern']) =>
  fixtureExercise(id, { name: `Exercise ${id}`, primaryMuscles, role, pattern });

const exercises = new Map(
  [
    exercise('squat', ['Quadriceps', 'Glutes'], 'main-compound'),
    exercise('hipThrust', ['Glutes']),
    exercise('bench', ['Chest']),
    exercise('row', ['Upper back']),
    exercise('curl', ['Biceps']),
    exercise('fly', ['Chest']),
    exercise('frontSquat', ['Quadriceps'], 'main-compound', 'squat'),
    exercise('pushUp', ['Chest'], 'secondary-compound', 'horizontal-push'),
    exercise('burpee', ['Full body'], 'secondary-compound', 'conditioning'),
    exercise('jacks', ['Full body'], 'isolation', 'conditioning'),
  ].map(entry => [entry.id, entry]),
);

const context = (overrides: Partial<RuleContext> = {}): RuleContext => ({
  publishDay,
  dayOne: publishDay,
  preferredWeekday: 'mon',
  level: 'intermediate',
  startDate: null,
  detailsPending: false,
  publishedBlocks: null,
  exercisesById: exercises,
  ...overrides,
});

const row = (exerciseId: string, slot: Slot = 'A', supersetGroup?: string): Row =>
  fixtureRow({ id: `${exerciseId}-${slot}`, exerciseId, slot, supersetGroup, restSeconds: 90 });

const session = (id: string, rows: Row[] = [row('bench')], name = id): Session => fixtureSession({ id, name, rows });

type Spec = {
  type?: BlockType;
  weeks?: number;
  sessions?: Session[];
  days?: Partial<Record<Weekday, string>>;
  cardio?: Partial<Record<Weekday, CardioPresetKind>>;
  targetMinutes?: number;
};

const WEEK: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const blocks = (...specs: Spec[]): Block[] =>
  specs.map((spec, index) => {
    const sessions = spec.sessions ?? [session('s1')];
    const calendar = Object.fromEntries(
      WEEK.map((day): [Weekday, CalendarEntry] => {
        const sessionId = spec.days?.[day];
        if (sessionId) return [day, { kind: 'session', sessionId }];
        if (spec.cardio?.[day]) return [day, { kind: 'cardio', cardioId: `${day}-cardio` }];
        return [day, { kind: 'rest' }];
      }),
    ) as Block['calendar'];
    return {
      id: `b${index + 1}`,
      originId: `o${index + 1}`,
      type: spec.type ?? 'hypertrophy',
      weeks: spec.weeks ?? 4,
      targetMinutes: spec.targetMinutes ?? 60,
      split: { shape: 'full-body', name: '', text: '' },
      calendar,
      sessions,
      cardioSessions: Object.entries(spec.cardio ?? {}).map(([weekday, kind]) => ({
        ...cardioPreset(kind, []),
        id: `${weekday}-cardio`,
      })),
    } as Block;
  });

const content = (planBlocks: Block[]) => ({ plan: { blocks: planBlocks } }) as Parameters<typeof warnings>[0];

const codes = (findings: { code: string }[]) => findings.map(finding => finding.code);

describe('blockingProblems sequence', () => {
  it('requires Foundation to come first', () => {
    const found = blockingProblems(content(blocks({ type: 'hypertrophy' }, { type: 'foundation' })), context());
    expect(codes(found)).toContain('foundation-not-first');
  });

  it('refuses a plan that starts with a Deload', () => {
    const found = blockingProblems(content(blocks({ type: 'deload', weeks: 1 })), context());
    expect(codes(found)).toContain('starts-with-deload');
  });

  it('refuses consecutive Deloads', () => {
    const found = blockingProblems(
      content(blocks({ type: 'foundation' }, { type: 'deload', weeks: 1 }, { type: 'deload', weeks: 1 })),
      context(),
    );
    expect(codes(found)).toContain('consecutive-deloads');
  });

  it('refuses a Deload that is not one week, naming the block', () => {
    const found = blockingProblems(content(blocks({ type: 'foundation' }, { type: 'deload', weeks: 2 })), context());
    expect(found).toContainEqual({ code: 'deload-not-one-week', blockId: 'b2' });
  });

  it('accepts a well-formed sequence', () => {
    const found = blockingProblems(content(blocks({ type: 'foundation' }, { type: 'deload', weeks: 1 })), context());
    expect(found).toEqual([]);
  });
});

describe('the window that must hold filled sessions', () => {
  const empty = session('s1', [row('')]);
  const filledThenEmpty = (firstWeeks: number) =>
    blocks({ type: 'foundation', weeks: firstWeeks, days: { mon: 's1' } }, { type: 'hypertrophy', weeks: 2, sessions: [empty], days: { mon: 's1' } });

  it('runs to the next check-in form when it falls later than two weeks', () => {
    // arrange
    const dayOne = addDays(publishDay, 2);

    // act
    const found = blockingProblems(content(filledThenEmpty(2)), context({ dayOne, preferredWeekday: 'mon' }));

    // assert
    expect(found).toContainEqual({ code: 'missing-sessions', blockId: 'b2', detail: 'Hypertrophy block 2' });
  });

  it('runs at least 14 days when the next check-in form is sooner', () => {
    // arrange
    const dayOne = addDays(publishDay, -13);

    // act
    const inside = blockingProblems(content(filledThenEmpty(3)), context({ dayOne, preferredWeekday: 'wed' }));
    const outside = blockingProblems(content(filledThenEmpty(5)), context({ dayOne, preferredWeekday: 'wed' }));

    // assert
    expect(codes(inside)).toContain('missing-sessions');
    expect(codes(outside)).not.toContain('missing-sessions');
  });

  it('looks past a check-in form that falls on the publish day', () => {
    // arrange
    const dayOne = addDays(publishDay, -14);

    // act
    const found = blockingProblems(content(filledThenEmpty(3)), context({ dayOne, preferredWeekday: 'tue' }));

    // assert
    expect(codes(found)).toContain('missing-sessions');
  });
});

describe('missing-sessions', () => {
  const emptySession = session('s1', [row('')]);

  it('flags a block inside the window whose sessions have no exercises', () => {
    const planBlocks = blocks({ type: 'foundation', weeks: 2, sessions: [emptySession], days: { mon: 's1' } });
    const found = blockingProblems(content(planBlocks), context());
    expect(found).toContainEqual({ code: 'missing-sessions', blockId: 'b1', detail: 'Foundation block 1' });
  });

  it('passes when the rows carry exercises', () => {
    const planBlocks = blocks({ type: 'foundation', weeks: 2, days: { mon: 's1' } });
    expect(codes(blockingProblems(content(planBlocks), context()))).not.toContain('missing-sessions');
  });

  it('ignores an empty block that starts after the window', () => {
    const planBlocks = blocks(
      { type: 'foundation', weeks: 2, days: { mon: 's1' } },
      { weeks: 2, days: { mon: 's1' } },
      { weeks: 4, sessions: [emptySession], days: { mon: 's1' } },
    );
    expect(codes(blockingProblems(content(planBlocks), context()))).not.toContain('missing-sessions');
  });

  it('leaves a block whose only gap is a cardio day to the cardio refusal', () => {
    // arrange
    const [block] = blocks({ type: 'foundation', weeks: 2, days: { mon: 's1' }, cardio: { wed: 'liss' } });
    const planBlocks = [{ ...block, cardioSessions: block.cardioSessions.map(cardio => ({ ...cardio, segments: [] })) }];

    // act
    const found = blockingProblems(content(planBlocks), context());

    // assert
    expect(found).toEqual([{ code: 'empty-cardio-day', blockId: 'b1', detail: 'Foundation block 1' }]);
  });

  it('measures the window from the publish day when day 1 is not set', () => {
    const planBlocks = blocks({ type: 'foundation', weeks: 2, sessions: [emptySession], days: { mon: 's1' } });
    const found = blockingProblems(content(planBlocks), context({ dayOne: null }));
    expect(codes(found)).toContain('missing-sessions');
  });
});

describe('empty-cardio-day', () => {
  const cardioLibrary = [fixtureExercise('bike', { name: 'Bike', type: 'cardio' }), fixtureExercise('burpee', { name: 'Burpee', tags: ['Conditioning'] })];
  const emptySession = session('s1', [row('')]);

  function withCardio(block: Block, segments: CardioSegment[]): Block {
    return { ...block, cardioSessions: block.cardioSessions.map(cardio => ({ ...cardio, segments })) };
  }

  function firstWeeks(spec: Spec = {}): Block {
    return blocks({ type: 'foundation', weeks: 2, days: { mon: 's1' }, cardio: { wed: 'liss' }, ...spec })[0];
  }

  it('refuses a needed block whose cardio day has a steady segment naming no exercise', () => {
    // arrange
    const block = withCardio(firstWeeks(), [{ id: 'g1', kind: 'steady', exerciseId: '', minutes: 30, intensity: 'easy' }]);

    // act
    const found = blockingProblems(content([block]), context({ dayOne: null }));

    // assert
    expect(found).toEqual([{ code: 'empty-cardio-day', blockId: 'b1', detail: 'Foundation block 1' }]);
  });

  it('refuses a needed block whose cardio day has rounds with no exercise', () => {
    // arrange
    const rounds = cardioPreset('hiit', []).segments.find(segment => segment.kind === 'rounds')!;
    const block = withCardio(firstWeeks(), [rounds]);

    // act
    const found = blockingProblems(content([block]), context({ dayOne: null }));

    // assert
    expect(codes(found)).toEqual(['empty-cardio-day']);
  });

  it('passes a cardio day whose every segment names an exercise', () => {
    // arrange
    const block = withCardio(firstWeeks(), cardioPreset('hiit', cardioLibrary).segments);

    // act
    const found = blockingProblems(content([block]), context({ dayOne: null }));

    // assert
    expect(found).toEqual([]);
  });

  it('passes once that day is a session with an exercise or a rest day', () => {
    // arrange
    const asSession = blocks({ type: 'foundation', weeks: 2, days: { mon: 's1', wed: 's1' } });
    const asRest = blocks({ type: 'foundation', weeks: 2, days: { mon: 's1' } });

    // act
    const found = [blockingProblems(content(asSession), context({ dayOne: null })), blockingProblems(content(asRest), context({ dayOne: null }))];

    // assert
    expect(found).toEqual([[], []]);
  });

  it('leaves an empty cardio day in a block that begins in week 4 or later', () => {
    // arrange
    const planBlocks = [
      ...blocks({ type: 'foundation', weeks: 3, days: { mon: 's1' } }),
      { ...withCardio(firstWeeks({ type: 'hypertrophy' }), []), id: 'b2' },
    ];

    // act
    const found = blockingProblems(content(planBlocks), context({ dayOne: null }));

    // assert
    expect(found).toEqual([]);
  });

  it('gives a block with an empty session and an empty cardio day both refusals, sessions first', () => {
    // arrange
    const block = withCardio(firstWeeks({ sessions: [emptySession] }), []);

    // act
    const found = blockingProblems(content([block]), context({ dayOne: null }));

    // assert
    expect(found).toEqual([
      { code: 'missing-sessions', blockId: 'b1', detail: 'Foundation block 1' },
      { code: 'empty-cardio-day', blockId: 'b1', detail: 'Foundation block 1' },
    ]);
  });

  it('keeps sequence problems first, then the blocks in plan order', () => {
    // arrange
    const planBlocks = [
      withCardio(blocks({ type: 'hypertrophy', weeks: 1, days: { mon: 's1' }, cardio: { wed: 'liss' } })[0], []),
      { ...blocks({ type: 'foundation', weeks: 1, sessions: [emptySession], days: { mon: 's1' } })[0], id: 'b2' },
    ];

    // act
    const found = blockingProblems(content(planBlocks), context({ dayOne: null }));

    // assert
    expect(found).toEqual([
      { code: 'foundation-not-first', blockId: 'b2' },
      { code: 'empty-cardio-day', blockId: 'b1', detail: 'Hypertrophy block 1' },
      { code: 'missing-sessions', blockId: 'b2', detail: 'Foundation block 2' },
    ]);
  });

  it('names the block and says how to clear the day', () => {
    // arrange
    const finding = { code: 'empty-cardio-day' as const, blockId: 'b1', detail: 'Foundation block 1' };

    // act
    const lines = [blockingMessage(finding), blockingSecondLine(finding)];

    // assert
    expect(lines).toEqual(['Foundation block 1 has an empty cardio day before the next check-in form', 'Build that cardio day, or make it a session or a rest day.']);
  });
});

describe('no-blocks', () => {
  it('refuses a plan with no blocks, naming no block', () => {
    // act
    const found = blockingProblems(content([]), context({ dayOne: null }));

    // assert
    expect(found).toEqual([{ code: 'no-blocks' }]);
  });

  it('says the plan has no blocks and where to add one', () => {
    // arrange
    const finding = { code: 'no-blocks' as const };

    // act
    const lines = [blockingMessage(finding), blockingSecondLine(finding)];

    // assert
    expect(lines).toEqual(['The plan has no blocks', 'Add a block from the overview.']);
  });

  it('gives no other refusal a second line', () => {
    // arrange
    const finding = { code: 'missing-sessions' as const, blockId: 'b1', detail: 'Foundation block 1' };

    // act
    const line = blockingSecondLine(finding);

    // assert
    expect(line).toBeNull();
  });
});

describe('a plan under way', () => {
  const planDayOne = new Date(2026, 11, 4);
  const emptySession = session('s1', [row('')]);
  const beginnerPlan = blocks(
    { type: 'foundation', weeks: 4, days: { mon: 's1' } },
    { type: 'hypertrophy', weeks: 6, days: { mon: 's1' } },
    { type: 'deload', weeks: 1, days: { mon: 's1' } },
  );
  const [foundation, hypertrophy, deload] = beginnerPlan;
  const newBlock = { ...blocks({ weeks: 4, days: { mon: 's1' } })[0], id: 'new', originId: 'new' };
  const underWay = (draftBlocks: Block[], today: Date) => ({ draftBlocks, publishedBlocks: beginnerPlan, dayOne: planDayOne, today });
  const onFourJanuary = new Date(2027, 0, 4);
  const onTwentySecondJanuary = new Date(2027, 0, 22);

  describe('placeRefusals', () => {
    it('refuses a draft without the started Hypertrophy, naming it by its published place', () => {
      // act
      const found = placeRefusals(underWay([foundation, deload], onFourJanuary));

      // assert
      expect(found).toEqual([{ code: 'started-block-missing', blockId: 'b2', block: 'Hypertrophy', detail: '2' }]);
      expect(found.map(blockingMessage)).toEqual(['Hypertrophy has started and is missing from this draft']);
      expect(missingBlockLine(found[0])).toBe('Hypertrophy, block 2, has started and is missing.');
    });

    it('refuses a draft that holds the started Hypertrophy after Deload', () => {
      // act
      const found = placeRefusals(underWay([foundation, deload, hypertrophy], onFourJanuary));

      // assert
      expect(found).toEqual([{ code: 'started-block-out-of-place', blockId: 'b2', block: 'Hypertrophy', detail: '2' }]);
      expect(found.map(blockingMessage)).toEqual(['Hypertrophy has started, so it stays block 2']);
    });

    it('refuses an ended Foundation held at 6 weeks, giving its published length', () => {
      // act
      const found = placeRefusals(underWay([{ ...foundation, weeks: 6 }, hypertrophy, deload], onFourJanuary));

      // assert
      expect(found).toEqual([{ code: 'ended-block-length-changed', blockId: 'b1', block: 'Foundation', detail: '4 weeks' }]);
      expect(found.map(blockingMessage)).toEqual(['Foundation ended at 4 weeks. Its length cannot change.']);
    });

    it('refuses Hypertrophy held at 2 weeks on 22 January, giving the weeks run', () => {
      // act
      const found = placeRefusals(underWay([foundation, { ...hypertrophy, weeks: 2 }, deload], onTwentySecondJanuary));

      // assert
      expect(found).toEqual([{ code: 'block-shorter-than-weeks-run', blockId: 'b2', block: 'Hypertrophy', detail: '4 weeks' }]);
      expect(found.map(blockingMessage)).toEqual(['Hypertrophy has already run 4 weeks']);
    });

    it('refuses nothing in a draft that keeps her place, or without a published version', () => {
      // act
      const found = [
        placeRefusals(underWay([foundation, { ...hypertrophy, weeks: 8 }, deload, newBlock], onFourJanuary)),
        placeRefusals({ draftBlocks: [deload], publishedBlocks: null, dayOne: null, today: onFourJanuary }),
      ];

      // assert
      expect(found).toEqual([[], []]);
    });

    it('is part of the blocking problems', () => {
      // act
      const found = blockingProblems(
        content([foundation, deload]),
        context({ dayOne: planDayOne, publishDay: onFourJanuary, publishedBlocks: beginnerPlan }),
      );

      // assert
      expect(codes(found)).toContain('started-block-missing');
    });
  });

  describe('the weeks run', () => {
    it('refuses a length of 2 in week 3 of a block and says 3 weeks have run', () => {
      // arrange
      const inWeekThree = new Date(2027, 0, 15);

      // act
      const [refusal] = placeRefusals(underWay([foundation, { ...hypertrophy, weeks: 2 }, deload], inWeekThree));

      // assert
      expect(weeksFloor(underWay(beginnerPlan, inWeekThree), hypertrophy)).toBe(3);
      expect(blockingMessage(refusal)).toBe('Hypertrophy has already run 3 weeks');
    });

    it('has no floor for a block that has not started or has ended', () => {
      // act
      const floors = [weeksFloor(underWay(beginnerPlan, onFourJanuary), deload), weeksFloor(underWay(beginnerPlan, onFourJanuary), foundation)];

      // assert
      expect(floors).toEqual([null, null]);
    });

    it('lets Hypertrophy become a Deload in its first week and refuses it in its second', () => {
      // act
      const refused = [refusesDeload(underWay(beginnerPlan, onFourJanuary), hypertrophy), refusesDeload(underWay(beginnerPlan, new Date(2027, 0, 8)), hypertrophy)];

      // assert
      expect(refused).toEqual([false, true]);
    });
  });

  describe('restoredBlocks', () => {
    it('puts a missing Hypertrophy back in second place as the published version holds it', () => {
      // act
      const restored = restoredBlocks(underWay([foundation, deload], onFourJanuary));

      // assert
      expect(restored).toEqual([foundation, hypertrophy, deload]);
    });

    it('moves Hypertrophy back to second place with the draft content', () => {
      // arrange
      const edited = { ...hypertrophy, targetMinutes: 45 };

      // act
      const restored = restoredBlocks(underWay([foundation, deload, edited], onFourJanuary));

      // assert
      expect(restored).toEqual([foundation, edited, deload]);
    });

    it('gives an ended Foundation its published 4 weeks', () => {
      // act
      const restored = restoredBlocks(underWay([{ ...foundation, weeks: 6 }, hypertrophy, deload], onFourJanuary));

      // assert
      expect(restored).toEqual([foundation, hypertrophy, deload]);
    });

    it('gives Hypertrophy held shorter than the weeks run its published 6 weeks', () => {
      // act
      const restored = restoredBlocks(underWay([foundation, { ...hypertrophy, weeks: 2 }, deload], onTwentySecondJanuary));

      // assert
      expect(restored).toEqual([foundation, hypertrophy, deload]);
    });

    it('gives a block turned into a Deload while ahead its published length and type', () => {
      // arrange
      const turned = { ...hypertrophy, type: 'deload' as const, weeks: 1 };

      // act
      const restored = restoredBlocks(underWay([foundation, turned, deload], new Date(2027, 0, 8)));

      // assert
      expect(restored[1]).toEqual({ ...turned, type: 'hypertrophy', weeks: 6 });
    });

    it('puts the started blocks first and the others after them in draft order', () => {
      // act
      const restored = restoredBlocks(underWay([foundation, newBlock, hypertrophy], onFourJanuary));

      // assert
      expect(restored).toEqual([foundation, hypertrophy, newBlock]);
    });

    it('returns a draft that breaks nothing unchanged', () => {
      // arrange
      const draft = [foundation, hypertrophy, newBlock, deload];

      // act
      const restored = restoredBlocks(underWay(draft, onFourJanuary));

      // assert
      expect(restored).toEqual(draft);
    });

    it('keeps the draft length of the block she is in when it is in place and long enough', () => {
      // arrange
      const draft = [foundation, { ...hypertrophy, weeks: 5 }, deload];

      // act
      const restored = restoredBlocks(underWay(draft, onTwentySecondJanuary));

      // assert
      expect(restored).toEqual(draft);
    });
  });

  describe('the sessions she needs next', () => {
    const unfilledHypertrophy = { ...hypertrophy, sessions: [emptySession] };
    const publishOn = (publishDay: Date, draftBlocks: Block[]) =>
      blockingProblems(content(draftBlocks), context({ publishDay, dayOne: planDayOne, publishedBlocks: beginnerPlan }));

    it('lets a version-2 draft leave Hypertrophy unfilled on 17 December and refuses it on 18 December', () => {
      // act
      const [early, due] = [publishOn(new Date(2026, 11, 17), [foundation, unfilledHypertrophy, deload]), publishOn(new Date(2026, 11, 18), [foundation, unfilledHypertrophy, deload])];

      // assert
      expect(early).toEqual([]);
      expect(due).toEqual([{ code: 'missing-sessions', blockId: 'b2', detail: 'Hypertrophy block 2' }]);
    });

    it('never needs an ended block, whatever the draft holds it to', () => {
      // arrange
      const unfilledFoundation = { ...foundation, weeks: 6, sessions: [emptySession] };

      // act
      const found = publishOn(onFourJanuary, [unfilledFoundation, hypertrophy, deload]);

      // assert
      expect(codes(found)).not.toContain('missing-sessions');
    });
  });
});

describe('isFilled', () => {
  it('is false for a block whose sessions are filled and whose one cardio day has no segment', () => {
    // arrange
    const [sessionsOnly] = blocks({ days: { mon: 's1' } });
    const [block] = blocks({ days: { mon: 's1' }, cardio: { wed: 'liss' } });
    const emptyCardio = { ...block, cardioSessions: block.cardioSessions.map(cardio => ({ ...cardio, segments: [] })) };

    // act
    const filled = [isFilled(sessionsOnly), isFilled(emptyCardio)];

    // assert
    expect(filled).toEqual([true, false]);
  });

  it('is false for a block with a scheduled session without an exercise', () => {
    // act
    const filled = isFilled(blocks({ sessions: [session('s1', [row('')])], days: { mon: 's1' } })[0]);

    // assert
    expect(filled).toBe(false);
  });
});

describe('loading weeks without a Deload', () => {
  it.each([
    ['beginner', 10],
    ['intermediate', 6],
    ['advanced', 5],
  ] as const)('warns a %s plan once loading weeks run past %s', (level, limit) => {
    // arrange
    const atLimit = blocks({ type: 'hypertrophy', weeks: limit - 1 }, { type: 'strength', weeks: 1 });
    const pastLimit = blocks({ type: 'hypertrophy', weeks: limit - 1 }, { type: 'strength', weeks: 2 });

    // act
    const [passed, found] = [warnings(content(atLimit), context({ level })), warnings(content(pastLimit), context({ level }))];

    // assert
    expect(codes(passed)).not.toContain('loading-weeks-without-deload');
    expect(found).toContainEqual({ code: 'loading-weeks-without-deload', blockId: 'b2', detail: String(limit) });
    expect(warningMessage(found.find(finding => finding.code === 'loading-weeks-without-deload')!)).toBe(
      `More than ${limit} loading weeks without a Deload`,
    );
  });

  it('does not count Foundation weeks and starts over after a Deload', () => {
    // arrange
    const planBlocks = blocks(
      { type: 'foundation', weeks: 4 },
      { type: 'hypertrophy', weeks: 6 },
      { type: 'deload', weeks: 1 },
      { type: 'hypertrophy', weeks: 6 },
    );

    // act
    const found = warnings(content(planBlocks), context({ level: 'intermediate' }));

    // assert
    expect(codes(found)).not.toContain('loading-weeks-without-deload');
  });

  it('does not let a Foundation block between two loading blocks reset the run', () => {
    // arrange
    const planBlocks = blocks({ type: 'hypertrophy', weeks: 4 }, { type: 'foundation', weeks: 2 }, { type: 'hypertrophy', weeks: 3 });

    // act
    const found = warnings(content(planBlocks), context({ level: 'intermediate' }));

    // assert
    expect(found).toContainEqual({ code: 'loading-weeks-without-deload', blockId: 'b3', detail: '6' });
  });
});

describe('cardio schedule warnings', () => {
  const legs = session('legs', [row('squat')], 'Lower A');

  it('counts a finisher of hard rounds as HIIT, but not rounds at a lower intensity', () => {
    // arrange
    const [block] = blocks({ cardio: { tue: 'hiit', thu: 'hiit', sat: 'finisher' } });
    const softened = {
      ...block,
      cardioSessions: block.cardioSessions.map(cardio =>
        cardio.name === 'Finisher' ? { ...cardio, segments: cardio.segments.map(segment => ({ ...segment, intensity: 'moderate' as const })) } : cardio,
      ),
    };

    // act
    const found = warnings(content([block]), context());
    const passed = warnings(content([softened]), context());

    // assert
    expect(codes(found)).toContain('hiit-over-two');
    expect(codes(passed)).not.toContain('hiit-over-two');
  });

  it('warns about more than two cardio sessions with intervals', () => {
    // arrange
    const three = blocks({ cardio: { tue: 'hiit', thu: 'hiit', sat: 'hiit' } });
    const two = blocks({ cardio: { tue: 'hiit', thu: 'hiit', sat: 'moderate' } });

    // act
    const [found, passed] = [warnings(content(three), context()), warnings(content(two), context())];

    // assert
    expect(codes(found)).toContain('hiit-over-two');
    expect(codes(passed)).not.toContain('hiit-over-two');
  });

  it('warns about intervals the day before a heavy leg session', () => {
    // arrange
    const planBlocks = blocks({ sessions: [legs], days: { tue: 'legs' }, cardio: { mon: 'hiit' } });

    // act
    const found = warnings(content(planBlocks), context());

    // assert
    expect(found).toContainEqual({ code: 'hiit-before-heavy-legs', blockId: 'b1', detail: 'Lower A' });
  });

  it('ignores steady cardio the day before a heavy leg session', () => {
    // arrange
    const planBlocks = blocks({ sessions: [legs], days: { tue: 'legs' }, cardio: { mon: 'moderate' } });

    // act
    const found = warnings(content(planBlocks), context());

    // assert
    expect(codes(found)).not.toContain('hiit-before-heavy-legs');
  });

  it('counts a cardio day as hard unless every segment is steady and easy', () => {
    // arrange
    const moderate = blocks({ days: { mon: 's1' }, cardio: { tue: 'moderate' } });
    const easy = blocks({ days: { mon: 's1' }, cardio: { tue: 'liss' } });

    // act
    const [found, passed] = [warnings(content(moderate), context()), warnings(content(easy), context())];

    // assert
    expect(found).toContainEqual({ code: 'hard-days-in-a-row', blockId: 'b1', detail: 'Mon and Tue' });
    expect(codes(passed)).not.toContain('hard-days-in-a-row');
  });
});

describe('slot pattern warnings', () => {
  it('leaves the pattern of each slot to the coach', () => {
    // arrange
    const chosen = session('s1', [row('frontSquat', 'A'), row('pushUp', 'C'), row('burpee', 'D')]);

    // act
    const found = warnings(content([blocks({ sessions: [chosen] })[0]]), context());

    // assert
    expect(found.filter(finding => finding.sessionId === 's1')).toEqual([]);
  });
});

describe('sequenceProblems', () => {
  it('reports only the order rules of the plan', () => {
    // arrange
    const planBlocks = blocks({ type: 'deload', weeks: 2 }, { type: 'foundation' }, { type: 'deload' }, { type: 'deload', weeks: 1 });

    // act
    const found = sequenceProblems(planBlocks);

    // assert
    expect(codes(found)).toEqual(['starts-with-deload', 'deload-not-one-week', 'foundation-not-first', 'deload-not-one-week', 'consecutive-deloads']);
  });
});

describe('ruleContextFor', () => {
  const published = { number: 1, state: 'published', content: content(blocks({ type: 'foundation' })) } as ProgramVersion;
  const draft = { number: 2, state: 'draft', content: content(blocks({ type: 'hypertrophy' })) } as ProgramVersion;
  const program = { level: 'advanced', versions: [published, draft] } as Program;
  const library = [...exercises.values()];

  it('reads day 1, the preferred check-in day and a pending details request from the journey', () => {
    // arrange
    const dayOne = addDays(publishDay, -7);
    const journey = {
      stage: 'needs-details',
      programReadyAt: dayOne,
      settings: { preferredCheckInWeekday: 'thu', preferredChannel: 'email' },
    } as unknown as ClientJourney;

    // act
    const ruleContext = ruleContextFor({ journey, program, draft, today: publishDay, exercises: library });

    // assert
    expect(ruleContext).toMatchObject({
      publishDay,
      dayOne,
      preferredWeekday: 'thu',
      level: 'advanced',
      startDate: null,
      detailsPending: true,
      publishedBlocks: published.content.plan.blocks,
    });
    expect(ruleContext.exercisesById.get('squat')).toBe(exercises.get('squat'));
  });

  it('falls back to no day 1 and a Monday check-in without a journey', () => {
    // act
    const ruleContext = ruleContextFor({ journey: null, program, draft, today: publishDay, exercises: library });

    // assert
    expect(ruleContext).toMatchObject({ dayOne: null, preferredWeekday: 'mon', detailsPending: false, startDate: null });
  });
});
