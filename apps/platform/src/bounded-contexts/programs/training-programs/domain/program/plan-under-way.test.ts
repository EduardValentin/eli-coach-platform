import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";
import { PlanUnderWay, type StartedPlan } from "./plan-under-way";
import { mapCalendar, type Block, type Session } from "./program-content";
import { ProgramVersion } from "./program-version";
import type { BlockType } from "./vocabulary";

function block(id: string, type: BlockType, weeks: number): Block {
  return {
    id,
    originId: `origin-${id}`,
    type,
    weeks,
    calendar: mapCalendar(() => ({ kind: "rest" })),
    sessions: [],
    cardioSessions: [],
  } as unknown as Block;
}

const foundation = block("foundation", "foundation", 4);
const hypertrophy = block("hypertrophy", "hypertrophy", 6);
const deload = block("deload", "deload", 1);
const published: StartedPlan = {
  blocks: [foundation, hypertrophy, deload],
  dayOne: CalendarDay.of(2026, 12, 4),
};
const draft = published.blocks.map((publishedBlock) => ({ ...publishedBlock }));

const sixWeekFoundation = { ...foundation, weeks: 6 };
const twoWeekHypertrophy = { ...hypertrophy, weeks: 2 };
const fourWeekHypertrophy = { ...hypertrophy, weeks: 4 };
const fiveWeekHypertrophy = { ...hypertrophy, weeks: 5 };
const editedHypertrophy = { ...hypertrophy, clientNote: "Rewritten" };
const added4Weeks = block("added", "strength", 4);
const newBlock = block("new", "strength", 3);

function on(year: number, month: number, day: number): PlanUnderWay {
  return PlanUnderWay.on(published, CalendarDay.of(year, month, day));
}

describe("PlanUnderWay standingOf", () => {
  it("reads the block she is in with the week under way counted", () => {
    // arrange
    const plan = on(2026, 12, 16);

    // act
    const standing = plan.standingOf(draft, 0);

    // assert
    expect(standing).toEqual({ status: "current", weeksRun: 2 });
  });

  it("dates a block ahead from day 1 without a landing week", () => {
    // arrange
    const plan = on(2026, 12, 16);

    // act
    const standing = plan.standingOf(draft, 1);

    // assert
    expect(standing).toMatchObject({
      status: "upcoming",
      firstDay: CalendarDay.of(2027, 1, 1),
      landingWeek: null,
    });
  });

  it("reads an ended block and the block that followed it", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const standings = [plan.standingOf(draft, 0), plan.standingOf(draft, 1)];

    // assert
    expect(standings).toEqual([
      { status: "ended", lastDay: CalendarDay.of(2026, 12, 31) },
      { status: "current", weeksRun: 1 },
    ]);
  });

  it("follows the published plan by origin, not the draft's lengths", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const standing = plan.standingOf(
      [sixWeekFoundation, hypertrophy, deload],
      1,
    );

    // assert
    expect(standing).toEqual({ status: "current", weeksRun: 1 });
  });

  it("dates an upcoming block from day 1 and the draft's lengths", () => {
    // arrange
    const plan = on(2026, 12, 16);

    // act
    const standing = plan.standingOf(
      [foundation, fourWeekHypertrophy, deload],
      2,
    );

    // assert
    expect(standing).toMatchObject({ firstDay: CalendarDay.of(2027, 1, 29) });
  });

  it("dates a block added after the plan has run out with the week she would land in", () => {
    // arrange
    const plan = on(2027, 3, 10);
    const extended = [...draft, added4Weeks];

    // act
    const standings = [
      plan.standingOf(extended, 2),
      plan.standingOf(extended, 3),
    ];

    // assert
    expect(standings[0]).toMatchObject({ status: "ended" });
    expect(standings[1]).toEqual({
      status: "upcoming",
      firstDay: CalendarDay.of(2027, 2, 19),
      lastDay: CalendarDay.of(2027, 3, 18),
      landingWeek: 3,
    });
  });

  it("treats a second block of a started origin as free", () => {
    // arrange
    const plan = on(2027, 1, 4);
    const copy = { ...hypertrophy, id: "hypertrophy-copy" };

    // act
    const standing = plan.standingOf([foundation, hypertrophy, copy], 2);

    // assert
    expect(standing).toMatchObject({ status: "upcoming" });
  });
});

describe("PlanUnderWay locks", () => {
  it("puts the first free place one past the last started block", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const place = plan.firstFreePlace(draft);

    // assert
    expect(place).toBe(2);
  });

  it("puts the first free place at the top before any block has started", () => {
    // arrange
    const plan = on(2026, 12, 1);

    // act
    const place = plan.firstFreePlace(draft);

    // assert
    expect(place).toBe(0);
  });

  it("floors the weeks of the block she is in only", () => {
    // arrange
    const plan = on(2026, 12, 16);

    // act
    const floors = [
      plan.weeksFloorOf(foundation),
      plan.weeksFloorOf(hypertrophy),
    ];

    // assert
    expect(floors).toEqual([2, null]);
  });

  it("refuses a Deload once more than one week of the block has run", () => {
    // arrange
    const firstWeek = on(2027, 1, 4);
    const secondWeek = on(2027, 1, 8);

    // act
    const refusals = [
      firstWeek.refusesDeloadFor(hypertrophy),
      secondWeek.refusesDeloadFor(hypertrophy),
    ];

    // assert
    expect(refusals).toEqual([false, true]);
  });

  it("names the draft block she is in, and none once the plan has run out", () => {
    // arrange
    const underWay = on(2026, 12, 16);
    const ranOut = on(2027, 3, 10);

    // act
    const current = [
      underWay.currentBlockOf(draft),
      ranOut.currentBlockOf(draft),
    ];

    // assert
    expect(current[0]).toBe(draft[0]);
    expect(current[1]).toBeNull();
  });

  it("says which blocks have started", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const started = [
      plan.isStarted(foundation),
      plan.isStarted(hypertrophy),
      plan.isStarted(deload),
      plan.isStarted(newBlock),
    ];

    // assert
    expect(started).toEqual([true, true, false, false]);
  });
});

describe("PlanUnderWay publishedSpanOf", () => {
  it("gives a block's published place, first day and length by origin", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const span = plan.publishedSpanOf(sixWeekFoundation);
    const later = plan.publishedSpanOf(twoWeekHypertrophy);

    // assert
    expect(span).toEqual({
      place: 1,
      firstDay: CalendarDay.of(2026, 12, 4),
      weeks: 4,
    });
    expect(later).toEqual({
      place: 2,
      firstDay: CalendarDay.of(2027, 1, 1),
      weeks: 6,
    });
  });

  it("gives nothing for a block the published plan does not hold", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const span = plan.publishedSpanOf(newBlock);

    // assert
    expect(span).toBeNull();
  });
});

describe("PlanUnderWay placeRefusalsOf", () => {
  it("refuses a draft missing a started block", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const refusals = plan.placeRefusalsOf([foundation, deload]);

    // assert
    expect(refusals).toEqual([
      {
        code: "started-block-missing",
        originId: hypertrophy.originId,
        place: 2,
        type: "hypertrophy",
      },
    ]);
  });

  it("refuses a started block moved out of its published place", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const refusals = plan.placeRefusalsOf([foundation, deload, hypertrophy]);

    // assert
    expect(refusals).toEqual([
      { code: "started-block-out-of-place", blockId: hypertrophy.id, place: 2 },
    ]);
  });

  it("refuses an ended block with another length", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const refusals = plan.placeRefusalsOf([
      sixWeekFoundation,
      hypertrophy,
      deload,
    ]);

    // assert
    expect(refusals).toEqual([
      { code: "ended-block-length-changed", blockId: foundation.id, weeks: 4 },
    ]);
  });

  it("refuses the block she is in held shorter than the weeks run", () => {
    // arrange
    const plan = on(2027, 1, 22);

    // act
    const refusals = plan.placeRefusalsOf([
      foundation,
      twoWeekHypertrophy,
      deload,
    ]);

    // assert
    expect(refusals).toEqual([
      {
        code: "block-shorter-than-weeks-run",
        blockId: hypertrophy.id,
        weeksRun: 4,
      },
    ]);
  });

  it("lists refusals in published order without a missing block moving the rest", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const refusals = plan.placeRefusalsOf([sixWeekFoundation, deload]);

    // assert
    expect(refusals).toEqual([
      { code: "ended-block-length-changed", blockId: foundation.id, weeks: 4 },
      {
        code: "started-block-missing",
        originId: hypertrophy.originId,
        place: 2,
        type: "hypertrophy",
      },
    ]);
  });

  it("does not refuse a started block whose inside changed", () => {
    // arrange
    const plan = on(2027, 1, 4);
    const foundationWithOtherSessions = {
      ...foundation,
      sessions: [{ id: "other-session" } as Session],
    };

    // act
    const refusals = plan.placeRefusalsOf([
      foundationWithOtherSessions,
      hypertrophy,
      deload,
    ]);

    // assert
    expect(refusals).toEqual([]);
  });

  it("does not refuse moving a block that is still ahead", () => {
    // arrange
    const plan = on(2026, 12, 16);

    // act
    const refusals = plan.placeRefusalsOf([foundation, deload, hypertrophy]);

    // assert
    expect(refusals).toEqual([]);
  });
});

describe("PlanUnderWay restored", () => {
  it("puts a missing started block back as published", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const restored = plan.restored([foundation, deload]);

    // assert
    expect(restored).toEqual([foundation, hypertrophy, deload]);
    expect(restored[1]).toBe(hypertrophy);
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
  });

  it("moves a started block back to its place with the draft's content", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const restored = plan.restored([foundation, deload, editedHypertrophy]);

    // assert
    expect(restored).toEqual([foundation, editedHypertrophy, deload]);
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
  });

  it("gives an ended block back its published length and keeps the rest of it", () => {
    // arrange
    const plan = on(2027, 1, 4);
    const rewritten = { ...sixWeekFoundation, clientNote: "Rewritten" };

    // act
    const restored = plan.restored([rewritten, hypertrophy, deload]);

    // assert
    expect(restored).toEqual([{ ...rewritten, weeks: 4 }, hypertrophy, deload]);
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
  });

  it("gives the block she is in back its published length when held too short", () => {
    // arrange
    const plan = on(2027, 1, 22);

    // act
    const restored = plan.restored([foundation, twoWeekHypertrophy, deload]);

    // assert
    expect(restored).toEqual([
      foundation,
      { ...twoWeekHypertrophy, weeks: 6 },
      deload,
    ]);
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
  });

  it("puts a new block that drifted above a started block after it", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const restored = plan.restored([foundation, newBlock, hypertrophy]);

    // assert
    expect(restored).toEqual([foundation, hypertrophy, newBlock]);
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
  });

  it("keeps the draft length of the block she is in when it is long enough", () => {
    // arrange
    const plan = on(2027, 1, 22);
    const draftBlocks = [foundation, fiveWeekHypertrophy, deload];

    // act
    const restored = plan.restored(draftBlocks);

    // assert
    expect(restored).toEqual(draftBlocks);
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
  });

  it("gives a block turned into a Deload back its published type when its length returns", () => {
    // arrange
    const plan = on(2027, 1, 8);
    const hypertrophyTurnedDeload = {
      ...hypertrophy,
      type: "deload" as const,
      weeks: 1,
    };

    // act
    const restored = plan.restored([
      foundation,
      hypertrophyTurnedDeload,
      deload,
    ]);

    // assert
    expect(restored[1]).toMatchObject({ type: "hypertrophy", weeks: 6 });
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
    expect(
      ProgramVersion.isWellFormed({
        plan: { blocks: restored },
      } as Parameters<typeof ProgramVersion.isWellFormed>[0]),
    ).toBe(true);
  });

  it("fills an empty draft with the started blocks as published", () => {
    // arrange
    const plan = on(2027, 1, 4);

    // act
    const restored = plan.restored([]);

    // assert
    expect(restored).toEqual([foundation, hypertrophy]);
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
  });

  it("judges the first of two blocks with one origin and keeps the second free", () => {
    // arrange
    const plan = on(2027, 1, 4);
    const copy = { ...hypertrophy, id: "hypertrophy-copy", weeks: 2 };

    // act
    const restored = plan.restored([foundation, copy, deload, hypertrophy]);

    // assert
    expect(restored).toEqual([foundation, copy, deload, hypertrophy]);
    expect(plan.placeRefusalsOf(restored)).toEqual([]);
  });
});
