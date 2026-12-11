import { describe, expect, it, vi } from "vitest";

import { RecordClientNotificationUseCase } from "./record-client-notification-use-case";

const CLIENT_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const ARRIVED_AT = new Date("2026-12-10T09:00:00.000Z");

describe("RecordClientNotificationUseCase", () => {
  it("records one draft for the client with the kind, facts, once key and arrival instant", async () => {
    // arrange
    const notificationInboxPort = {
      record: vi.fn().mockResolvedValue(undefined),
    };
    const useCase = new RecordClientNotificationUseCase({
      notificationInboxPort,
    });

    // act
    await useCase.execute({
      clientId: CLIENT_ID,
      kind: "program.published",
      facts: { publication: "first" },
      onceKey: "program:p1:version:1:published",
      arrivedAt: ARRIVED_AT,
    });

    // assert
    expect(notificationInboxPort.record).toHaveBeenCalledExactlyOnceWith({
      drafts: [
        {
          recipient: { party: "client", clientId: CLIENT_ID },
          kind: "program.published",
          facts: { publication: "first" },
          arrivedAt: ARRIVED_AT,
          onceKey: "program:p1:version:1:published",
        },
      ],
      at: ARRIVED_AT,
    });
  });
});
