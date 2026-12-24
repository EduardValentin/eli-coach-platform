import { describe, expect, it, vi } from "vitest";

import { NotificationRecipient } from "./notification-recipient";
import { RecordCoachNotificationUseCase } from "./record-coach-notification-use-case";

const ARRIVED_AT = new Date("2026-12-10T09:00:00.000Z");

describe("RecordCoachNotificationUseCase", () => {
  it("records one draft for the coach with the kind, facts, once key and arrival moment", async () => {
    // arrange
    const notificationInboxPort = {
      record: vi.fn().mockResolvedValue(undefined),
    };
    const useCase = new RecordCoachNotificationUseCase({
      notificationInboxPort,
    });

    // act
    await useCase.execute({
      kind: "check-in-form.sent",
      facts: { clientName: "Ana Pop" },
      onceKey: "check-in-form:f1:sent",
      arrivedAt: ARRIVED_AT,
    });

    // assert
    expect(notificationInboxPort.record).toHaveBeenCalledExactlyOnceWith({
      drafts: [
        {
          recipient: NotificationRecipient.coach().toSnapshot(),
          kind: "check-in-form.sent",
          facts: { clientName: "Ana Pop" },
          arrivedAt: ARRIVED_AT,
          onceKey: "check-in-form:f1:sent",
        },
      ],
      at: ARRIVED_AT,
    });
  });
});
