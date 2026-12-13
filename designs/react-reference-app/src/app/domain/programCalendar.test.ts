import { describe, expect, it } from 'vitest';
import type { ClientJourney } from './journey';
import type { Block } from './program';
import {
  blockDates,
  blockSpan,
  blockStanding,
  checkInWeekdayOf,
  weeklyRuleWeekdayOf,
  checkpointDate,
  checkpointsWithin,
  currentPosition,
  daysUntil,
  nextCheckpoint,
  planWeeks,
  publishedSpanOf,
  weekdayOf,
  weekRangeOf,
} from './programCalendar';

const blockOf = (weeks: number, calibrationWeek: boolean) => ({ weeks, calibrationWeek }) as Block;
const blocks = [blockOf(4, false), blockOf(6, true), blockOf(1, false)];
const dayOne = new Date(2026, 8, 16);

describe('plan layout', () => {
  it('sums block weeks', () => {
    expect(planWeeks(blocks)).toBe(11);
    expect(planWeeks([])).toBe(0);
  });

  it('gives each block a 1-based inclusive week span', () => {
    expect(blockSpan(blocks, 0)).toEqual({ startWeek: 1, endWeek: 4 });
    expect(blockSpan(blocks, 1)).toEqual({ startWeek: 5, endWeek: 10 });
    expect(blockSpan(blocks, 2)).toEqual({ startWeek: 11, endWeek: 11 });
  });

  it('gives each block start and end dates', () => {
    expect(blockDates(blocks, 1, dayOne)).toEqual({ start: new Date(2026, 9, 14), end: new Date(2026, 10, 24) });
    expect(blockDates(blocks, 0, dayOne)).toEqual({ start: new Date(2026, 8, 16), end: new Date(2026, 9, 13) });
  });
});

describe('currentPosition', () => {
  it('stays in week 1 until day 7 ends', () => {
    expect(currentPosition(blocks, dayOne, new Date(2026, 8, 22))).toEqual({
      status: 'in-plan',
      blockIndex: 0,
      weekOfBlock: 1,
      weekOfPlan: 1,
      totalWeeks: 11,
      calibration: false,
    });
  });

  it('moves to week 2 on day 8', () => {
    expect(currentPosition(blocks, dayOne, new Date(2026, 8, 23))).toMatchObject({ weekOfBlock: 2, weekOfPlan: 2 });
  });

  it('flags the calibration week of a block that has one', () => {
    expect(currentPosition(blocks, dayOne, new Date(2026, 9, 14))).toMatchObject({
      status: 'in-plan',
      blockIndex: 1,
      weekOfBlock: 1,
      weekOfPlan: 5,
      calibration: true,
    });
    expect(currentPosition(blocks, dayOne, new Date(2026, 9, 21))).toMatchObject({ weekOfBlock: 2, calibration: false });
  });

  it('is in the last week on the last day and ended after it', () => {
    expect(currentPosition(blocks, dayOne, new Date(2026, 11, 1))).toMatchObject({ status: 'in-plan', weekOfPlan: 11 });
    expect(currentPosition(blocks, dayOne, new Date(2026, 11, 2))).toEqual({ status: 'ended' });
  });

  it('is before without a day 1 or when today precedes it', () => {
    expect(currentPosition(blocks, null, new Date(2026, 8, 22))).toEqual({ status: 'before' });
    expect(currentPosition(blocks, dayOne, new Date(2026, 8, 15))).toEqual({ status: 'before' });
  });

  it('ignores the time of day', () => {
    expect(currentPosition(blocks, dayOne, new Date(2026, 8, 22, 23, 59))).toMatchObject({ weekOfPlan: 1 });
  });
});

describe('weekdayOf', () => {
  it('starts the week on Monday', () => {
    expect(weekdayOf(new Date(2026, 8, 14))).toBe('mon');
    expect(weekdayOf(new Date(2026, 8, 16))).toBe('wed');
    expect(weekdayOf(new Date(2026, 8, 20))).toBe('sun');
  });
});

describe('checkpoints', () => {
  it('lands on the preferred weekday on or after day 1 + 14n', () => {
    expect(checkpointDate(dayOne, 'mon', 1)).toEqual(new Date(2026, 9, 5));
    expect(checkpointDate(dayOne, 'mon', 2)).toEqual(new Date(2026, 9, 19));
    expect(checkpointDate(dayOne, 'wed', 1)).toEqual(new Date(2026, 8, 30));
  });

  it('finds the next checkpoint on or after today', () => {
    expect(nextCheckpoint(dayOne, 'mon', new Date(2026, 9, 5))).toEqual(new Date(2026, 9, 5));
    expect(nextCheckpoint(dayOne, 'mon', new Date(2026, 9, 6))).toEqual(new Date(2026, 9, 19));
    expect(nextCheckpoint(dayOne, 'mon', new Date(2026, 8, 16))).toEqual(new Date(2026, 9, 5));
  });

  it('lists checkpoints up to and including a date', () => {
    expect(checkpointsWithin(dayOne, 'mon', new Date(2026, 9, 19))).toEqual([new Date(2026, 9, 5), new Date(2026, 9, 19)]);
    expect(checkpointsWithin(dayOne, 'mon', new Date(2026, 9, 4))).toEqual([]);
  });
});

describe('daysUntil', () => {
  it('counts calendar days both ways', () => {
    expect(daysUntil(new Date(2026, 8, 16), new Date(2026, 8, 23))).toBe(7);
    expect(daysUntil(new Date(2026, 8, 23), new Date(2026, 8, 16))).toBe(-7);
    expect(daysUntil(new Date(2026, 8, 16, 18), new Date(2026, 8, 17, 6))).toBe(1);
  });

  it('is exact across the October daylight saving change', () => {
    expect(daysUntil(new Date(2026, 9, 24), new Date(2026, 9, 26))).toBe(2);
  });
});

describe('weeklyRuleWeekdayOf', () => {
  it('numbers the weekdays as a weekly check-in rule does, from Sunday as 0', () => {
    // act
    const days = (['sun', 'mon', 'wed', 'sat'] as const).map(weeklyRuleWeekdayOf);

    // assert
    expect(days).toEqual([0, 1, 3, 6]);
  });
});

describe('checkInWeekdayOf', () => {
  it('reads her preferred check-in weekday from her settings', () => {
    // arrange
    const journey = { settings: { preferredCheckInWeekday: 'thu', preferredChannel: 'email' } } as ClientJourney;

    // act
    const weekday = checkInWeekdayOf(journey);

    // assert
    expect(weekday).toBe('thu');
  });

  it('defaults to Monday before her preferences are set', () => {
    // arrange
    const journey = { settings: { preferredCheckInWeekday: null, preferredChannel: null } } as ClientJourney;

    // act
    const weekdays = [checkInWeekdayOf(journey), checkInWeekdayOf(null)];

    // assert
    expect(weekdays).toEqual(['mon', 'mon']);
  });
});

describe('blockStanding', () => {
  const beginnerBlock = (type: Block['type'], weeks: number) => ({ id: type, originId: type, type, weeks }) as Block;
  const foundation = beginnerBlock('foundation', 4);
  const hypertrophy = beginnerBlock('hypertrophy', 6);
  const deload = beginnerBlock('deload', 1);
  const beginnerPlan = [foundation, hypertrophy, deload];
  const planDayOne = new Date(2026, 11, 4);
  const standings = (draftBlocks: Block[], today: Date) =>
    draftBlocks.map((_, index) => blockStanding({ draftBlocks, publishedBlocks: beginnerPlan, dayOne: planDayOne, today }, index));

  it('reads the block she is in and when the others start on 16 December', () => {
    // act
    const found = standings(beginnerPlan, new Date(2026, 11, 16));

    // assert
    expect(found).toEqual([
      { status: 'current', weeksRun: 2 },
      { status: 'upcoming', firstDay: new Date(2027, 0, 1), lastDay: new Date(2027, 1, 11), landingWeek: null },
      { status: 'upcoming', firstDay: new Date(2027, 1, 12), lastDay: new Date(2027, 1, 18), landingWeek: null },
    ]);
  });

  it('reads Foundation ended and Hypertrophy in its first week on 4 January 2027', () => {
    // act
    const [first, second] = standings(beginnerPlan, new Date(2027, 0, 4));

    // assert
    expect(first).toEqual({ status: 'ended', lastDay: new Date(2026, 11, 31) });
    expect(second).toEqual({ status: 'current', weeksRun: 1 });
  });

  it('follows the published plan, not the draft lengths, for a started block', () => {
    // arrange
    const draft = [{ ...foundation, weeks: 6 }, hypertrophy, deload];

    // act
    const [first, second] = standings(draft, new Date(2027, 0, 4));

    // assert
    expect(first).toEqual({ status: 'ended', lastDay: new Date(2026, 11, 31) });
    expect(second).toEqual({ status: 'current', weeksRun: 1 });
  });

  it('dates a block whose counterpart has not started from the draft lengths', () => {
    // arrange
    const draft = [foundation, { ...hypertrophy, weeks: 4 }, deload];

    // act
    const found = standings(draft, new Date(2026, 11, 16));

    // assert
    expect(found[2]).toEqual({ status: 'upcoming', firstDay: new Date(2027, 0, 29), lastDay: new Date(2027, 1, 4), landingWeek: null });
  });

  it('ends every block once the plan has run out and dates a block added after them with the week she would land in', () => {
    // arrange
    const draft = [...beginnerPlan, { id: 'added', originId: 'added', type: 'hypertrophy', weeks: 4 } as Block];

    // act
    const found = standings(draft, new Date(2027, 2, 10));

    // assert
    expect(found.slice(0, 3).map(standing => standing.status)).toEqual(['ended', 'ended', 'ended']);
    expect(found[3]).toEqual({ status: 'upcoming', firstDay: new Date(2027, 1, 19), lastDay: new Date(2027, 2, 18), landingWeek: 3 });
  });

  it('gives a draft block its published place, first day and length, and none to a block the published version lacks', () => {
    // arrange
    const added = { id: 'added', originId: 'added', type: 'hypertrophy', weeks: 4 } as Block;
    const copy = { ...hypertrophy, id: 'copy' };
    const plan = { draftBlocks: [{ ...foundation, weeks: 6 }, hypertrophy, copy, added], publishedBlocks: beginnerPlan, dayOne: planDayOne, today: new Date(2027, 0, 4) };

    // act
    const spans = plan.draftBlocks.map(block => publishedSpanOf(plan, block));

    // assert
    expect(spans).toEqual([
      { place: 1, firstDay: new Date(2026, 11, 4), weeks: 4 },
      { place: 2, firstDay: new Date(2027, 0, 1), weeks: 6 },
      null,
      null,
    ]);
  });

  it('leaves every block undated without a published version', () => {
    // act
    const found = beginnerPlan.map((_, index) =>
      blockStanding({ draftBlocks: beginnerPlan, publishedBlocks: null, dayOne: null, today: new Date(2026, 11, 16) }, index),
    );

    // assert
    expect(found).toEqual([{ status: 'undated' }, { status: 'undated' }, { status: 'undated' }]);
  });
});

describe('weekRangeOf', () => {
  it('spans a week from its first day to its last, and has no range before day 1 is set', () => {
    // arrange
    const days = [{ date: new Date(2026, 8, 14) }, { date: new Date(2026, 8, 15) }, { date: new Date(2026, 8, 20) }];

    // act
    const range = weekRangeOf(days);

    // assert
    expect(range).toEqual({ start: new Date(2026, 8, 14), end: new Date(2026, 8, 20) });
    expect(weekRangeOf(days.map(() => ({ date: null })))).toBeNull();
  });
});
