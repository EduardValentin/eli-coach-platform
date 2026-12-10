import { describe, expect, it } from "vitest";

import type {
  ProgramStatus,
  ProgramStatusKind,
} from "~/bounded-contexts/sales/subscriptions/public/program-status";

import { awaitedProgramLineOf } from "./program-status-copy";

const WORK_STARTS_ON = "2026-12-19T00:00:00.000Z";

function statusOf(
  kind: ProgramStatusKind,
  workStartsOn: string | null = null,
): ProgramStatus {
  return {
    kind,
    submittedAt: "2026-12-05T09:00:00.000Z",
    workStartsOn,
    startNowUntil: workStartsOn,
  };
}

describe("awaitedProgramLineOf", () => {
  it.each([
    ["without waiting", null],
    ["while she also waits", WORK_STARTS_ON],
  ])("says the coach asked for details, %s", (_case, workStartsOn) => {
    // arrange
    const status = statusOf("needs-details", workStartsOn);

    // act
    const line = awaitedProgramLineOf(status);

    // assert
    expect(line).toEqual({ kind: "details-asked" });
  });

  it.each(["submitted", "in-review", "approved"] as const)(
    "gives the start date while she waits (%s)",
    (kind) => {
      // arrange
      const status = statusOf(kind, WORK_STARTS_ON);

      // act
      const line = awaitedProgramLineOf(status);

      // assert
      expect(line).toEqual({ kind: "waiting", workStartsOn: WORK_STARTS_ON });
    },
  );

  it.each([
    ["submitted", "Eli has your answers and will start on them soon."],
    [
      "in-review",
      "You'll see the next step here as soon as she has looked through your answers.",
    ],
    ["approved", "Eli is putting your program together."],
  ] as const)(
    "keeps the dashboard's line once nothing else applies (%s)",
    (kind, expected) => {
      // arrange
      const status = statusOf(kind);

      // act
      const line = awaitedProgramLineOf(status);

      // assert
      expect(line).toEqual({ kind: "standing", line: expected });
    },
  );

  it("falls back when her status is unknown", () => {
    // arrange
    const status = null;

    // act
    const line = awaitedProgramLineOf(status);

    // assert
    expect(line).toEqual({
      kind: "standing",
      line: "Your coach is building it from your answers.",
    });
  });
});
