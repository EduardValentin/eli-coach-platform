import { describe, expect, it, vi } from "vitest";

import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { ClientBellFacadeAdapter } from "./client-bell-facade-adapter.server";

const CLIENT_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

describe("ClientBellFacadeAdapter", () => {
  it("records the item with its arrival as a date, inside the unit of work", async () => {
    // arrange
    const events: string[] = [];
    const recordClientNotificationUseCase = {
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
    const facade = new ClientBellFacadeAdapter({
      recordClientNotificationUseCase,
      unitOfWork,
    });

    // act
    await facade.record({
      clientId: CLIENT_ID,
      kind: "program.published",
      facts: { publication: "later" },
      onceKey: "program:p1:version:2:published",
      arrivedAt: "2026-12-10T09:00:00.000Z",
    });

    // assert
    expect(recordClientNotificationUseCase.execute).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      kind: "program.published",
      facts: { publication: "later" },
      onceKey: "program:p1:version:2:published",
      arrivedAt: new Date("2026-12-10T09:00:00.000Z"),
    });
    expect(events).toEqual(["opened", "recorded", "closed"]);
  });
});
