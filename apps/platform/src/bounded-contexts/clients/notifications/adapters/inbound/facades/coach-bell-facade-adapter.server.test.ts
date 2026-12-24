import { describe, expect, it, vi } from "vitest";

import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { CoachBellFacadeAdapter } from "./coach-bell-facade-adapter.server";

describe("CoachBellFacadeAdapter", () => {
  it("records inside a unit of work with the arrival moment as a Date", async () => {
    // arrange
    const events: string[] = [];
    const recordCoachNotificationUseCase = {
      execute: vi.fn(async () => {
        events.push("recorded");
      }),
    };
    const unitOfWork: UnitOfWork = async (work) => {
      events.push("opened");
      const result = await work();
      events.push("closed");
      return result;
    };
    const facade = new CoachBellFacadeAdapter({
      recordCoachNotificationUseCase,
      unitOfWork,
    });

    // act
    await facade.record({
      kind: "check-in-form.sent",
      facts: { clientName: "Ana Pop" },
      onceKey: "check-in-form:f1:sent",
      arrivedAt: "2026-12-10T09:00:00.000Z",
    });

    // assert
    expect(
      recordCoachNotificationUseCase.execute,
    ).toHaveBeenCalledExactlyOnceWith({
      kind: "check-in-form.sent",
      facts: { clientName: "Ana Pop" },
      onceKey: "check-in-form:f1:sent",
      arrivedAt: new Date("2026-12-10T09:00:00.000Z"),
    });
    expect(events).toEqual(["opened", "recorded", "closed"]);
  });
});
