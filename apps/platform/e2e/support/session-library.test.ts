import { describe, expect, it } from "vitest";

import { lastSessionOfPlanWeek } from "./session-library";

describe("lastSessionOfPlanWeek", () => {
  it.each([
    ["mon", "Full Body C"],
    ["tue", "Full Body A"],
    ["wed", "Full Body A"],
    ["thu", "Full Body B"],
    ["fri", "Full Body B"],
    ["sat", "Full Body C"],
    ["sun", "Full Body C"],
  ] as const)(
    "names the last session of a plan week that starts on %s",
    (planStartsOn, session) => {
      // act
      const last = lastSessionOfPlanWeek(planStartsOn);

      // assert
      expect(last.name).toBe(session);
    },
  );
});
