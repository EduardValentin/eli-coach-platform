import { describe, expect, it } from "vitest";

import { CalendarDay } from "./calendar-day";
import { FormTurn, type WeeklyCall } from "./form-turn";

const DAY_ONE = CalendarDay.of(2026, 12, 4);
const CALL_A: WeeklyCall = {
  id: "call-a",
  startsAt: new Date("2026-12-07T08:00:00.000Z"),
};
const CALL_B: WeeklyCall = {
  id: "call-b",
  startsAt: new Date("2026-12-14T08:00:00.000Z"),
};

describe("FormTurn", () => {
  it("counts a form for her next weekly call and leaves her turn open while none counts for it", () => {
    // arrange
    const turn = FormTurn.at({
      nextWeeklyCall: CALL_A,
      dayOne: DAY_ONE,
      today: CalendarDay.of(2026, 12, 5),
    });

    // act
    const standing = turn.standingAmong([]);

    // assert
    expect(turn.weeklyCallId).toBe("call-a");
    expect(standing).toEqual({ status: "open" });
  });

  it("takes her turn once a form counts for her next weekly call, and says she can send again at that call's time", () => {
    // arrange
    const turn = FormTurn.at({
      nextWeeklyCall: CALL_A,
      dayOne: DAY_ONE,
      today: CalendarDay.of(2026, 12, 5),
    });

    // act
    const standing = turn.standingAmong([
      { weeklyCallId: "call-a", planWeek: 1 },
    ]);

    // assert
    expect(standing).toEqual({
      status: "sent",
      nextSend: { kind: "weekly-call", at: CALL_A.startsAt },
    });
  });

  it("opens her turn for the following call although she sent one for the last", () => {
    // arrange
    const turn = FormTurn.at({
      nextWeeklyCall: CALL_B,
      dayOne: DAY_ONE,
      today: CalendarDay.of(2026, 12, 8),
    });

    // act
    const standing = turn.standingAmong([
      { weeklyCallId: "call-a", planWeek: 1 },
    ]);

    // assert
    expect(standing).toEqual({ status: "open" });
  });

  it("counts plan week 1 through 10 December and plan week 2 from 11 December", () => {
    // arrange
    const facts = { nextWeeklyCall: null, dayOne: DAY_ONE };

    // act
    const weeks = [
      FormTurn.at({ ...facts, today: CalendarDay.of(2026, 12, 4) }).planWeek,
      FormTurn.at({ ...facts, today: CalendarDay.of(2026, 12, 10) }).planWeek,
      FormTurn.at({ ...facts, today: CalendarDay.of(2026, 12, 11) }).planWeek,
    ];

    // assert
    expect(weeks).toEqual([1, 1, 2]);
  });

  it("counts plan week 1 on a day before day 1", () => {
    // arrange
    const facts = { nextWeeklyCall: null, dayOne: DAY_ONE };

    // act
    const turn = FormTurn.at({ ...facts, today: CalendarDay.of(2026, 11, 20) });

    // assert
    expect(turn.planWeek).toBe(1);
  });

  it("takes her turn for the plan week when no weekly call is ahead, and says the next plan week's first day", () => {
    // arrange
    const turn = FormTurn.at({
      nextWeeklyCall: null,
      dayOne: DAY_ONE,
      today: CalendarDay.of(2026, 12, 10),
    });

    // act
    const standing = turn.standingAmong([{ weeklyCallId: null, planWeek: 1 }]);

    // assert
    expect(turn.weeklyCallId).toBeNull();
    expect(standing.status).toBe("sent");
    expect(
      standing.status === "sent" &&
        standing.nextSend.kind === "plan-week" &&
        standing.nextSend.day.toIsoDate(),
    ).toBe("2026-12-11");
  });

  it("counts a form sent for a weekly call against her plan week once no call is ahead", () => {
    // arrange
    const turn = FormTurn.at({
      nextWeeklyCall: null,
      dayOne: DAY_ONE,
      today: CalendarDay.of(2026, 12, 9),
    });

    // act
    const standing = turn.standingAmong([{ weeklyCallId: "c1", planWeek: 1 }]);

    // assert
    expect(standing.status).toBe("sent");
  });

  it("leaves her turn open in a plan week that holds no form", () => {
    // arrange
    const turn = FormTurn.at({
      nextWeeklyCall: null,
      dayOne: DAY_ONE,
      today: CalendarDay.of(2026, 12, 11),
    });

    // act
    const standing = turn.standingAmong([{ weeklyCallId: null, planWeek: 1 }]);

    // assert
    expect(standing).toEqual({ status: "open" });
  });

  it("lets her send for her next weekly call although she sent this plan week's form", () => {
    // arrange
    const turn = FormTurn.at({
      nextWeeklyCall: CALL_A,
      dayOne: DAY_ONE,
      today: CalendarDay.of(2026, 12, 5),
    });

    // act
    const standing = turn.standingAmong([{ weeklyCallId: null, planWeek: 1 }]);

    // assert
    expect(standing).toEqual({ status: "open" });
  });

  it("keeps counting plan weeks after the plan's last week", () => {
    // arrange
    const facts = { nextWeeklyCall: null, dayOne: DAY_ONE };

    // act
    const turn = FormTurn.at({ ...facts, today: CalendarDay.of(2027, 6, 1) });

    // assert
    expect(turn.planWeek).toBe(26);
  });

  it("keeps seven days in the plan week that holds a daylight-saving change", () => {
    // arrange
    const facts = { nextWeeklyCall: null, dayOne: CalendarDay.of(2027, 3, 26) };

    // act
    const weeks = [
      FormTurn.at({ ...facts, today: CalendarDay.of(2027, 4, 1) }).planWeek,
      FormTurn.at({ ...facts, today: CalendarDay.of(2027, 4, 2) }).planWeek,
    ];

    // assert
    expect(weeks).toEqual([1, 2]);
  });
});

describe("FormTurn#isFormDueAmong", () => {
  const SENT_ON_10_DECEMBER = {
    weeklyCallId: null,
    planWeek: 1,
    sentOn: CalendarDay.of(2026, 12, 10),
  };
  const SENT_FOR_CALL_A = {
    weeklyCallId: "call-a",
    planWeek: 2,
    sentOn: CalendarDay.of(2026, 12, 14),
  };

  it.each([
    {
      name: "nothing is due on the 13th day after day 1",
      today: CalendarDay.of(2026, 12, 17),
      nextWeeklyCall: null,
      sentForms: [],
      due: false,
    },
    {
      name: "a form is due on the 14th day after day 1",
      today: CalendarDay.of(2026, 12, 18),
      nextWeeklyCall: null,
      sentForms: [],
      due: true,
    },
    {
      name: "a form stays due on later days",
      today: CalendarDay.of(2027, 2, 1),
      nextWeeklyCall: null,
      sentForms: [],
      due: true,
    },
    {
      name: "nothing is due on the 13th day after her last form",
      today: CalendarDay.of(2026, 12, 23),
      nextWeeklyCall: null,
      sentForms: [SENT_ON_10_DECEMBER],
      due: false,
    },
    {
      name: "a form is due on the 14th day after her last form",
      today: CalendarDay.of(2026, 12, 24),
      nextWeeklyCall: null,
      sentForms: [SENT_ON_10_DECEMBER],
      due: true,
    },
    {
      name: "the latest form counts, whatever the order",
      today: CalendarDay.of(2026, 12, 24),
      nextWeeklyCall: null,
      sentForms: [
        {
          weeklyCallId: null,
          planWeek: 2,
          sentOn: CalendarDay.of(2026, 12, 16),
        },
        {
          weeklyCallId: null,
          planWeek: 1,
          sentOn: CalendarDay.of(2026, 12, 5),
        },
      ],
      due: false,
    },
    {
      name: "nothing is due while her next weekly call's form is sent",
      today: CalendarDay.of(2026, 12, 29),
      nextWeeklyCall: {
        ...CALL_A,
        startsAt: new Date("2026-12-30T08:00:00.000Z"),
      },
      sentForms: [SENT_FOR_CALL_A],
      due: false,
    },
    {
      name: "a form is due once that call has passed",
      today: CalendarDay.of(2026, 12, 31),
      nextWeeklyCall: {
        ...CALL_B,
        startsAt: new Date("2027-01-06T08:00:00.000Z"),
      },
      sentForms: [SENT_FOR_CALL_A],
      due: true,
    },
  ])("$name", ({ today, nextWeeklyCall, sentForms, due }) => {
    // arrange
    const turn = FormTurn.at({ nextWeeklyCall, dayOne: DAY_ONE, today });

    // act
    const isDue = turn.isFormDueAmong(sentForms);

    // assert
    expect(isDue).toBe(due);
  });
});

describe("FormTurn#dueDayAmong", () => {
  const TURN = FormTurn.at({
    nextWeeklyCall: null,
    dayOne: CalendarDay.of(2026, 10, 15),
    today: CalendarDay.of(2026, 12, 24),
  });
  const NOVEMBER = { sentOn: CalendarDay.of(2026, 11, 24) };
  const DECEMBER = { sentOn: CalendarDay.of(2026, 12, 8) };

  it.each([
    { name: "day 1 when none is sent", sentForms: [], due: "2026-10-29" },
    {
      name: "her last form",
      sentForms: [NOVEMBER, DECEMBER],
      due: "2026-12-22",
    },
    {
      name: "her last form, listed newest first",
      sentForms: [DECEMBER, NOVEMBER],
      due: "2026-12-22",
    },
  ])("names the 14th day after $name", ({ sentForms, due }) => {
    // arrange
    const turn = TURN;

    // act
    const day = turn.dueDayAmong(sentForms);

    // assert
    expect(day.toIsoDate()).toBe(due);
  });
});
