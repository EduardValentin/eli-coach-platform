import { describe, expect, it } from "vitest";

import type { Requester } from "./attachment-incidents-port";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import { RemoveCheckInFormAttachmentUseCase } from "./remove-check-in-form-attachment-use-case";

const NOW = new Date("2026-12-14T10:00:00.000Z");
const HER = { role: "CLIENT", authSubjectId: "subject-her" } as const;
const OTHER_CLIENT = {
  role: "CLIENT",
  authSubjectId: "subject-other",
} as const;
const COACH = { role: "COACH", authSubjectId: "subject-coach" } as const;
const CLIENTS: Record<string, string> = {
  "subject-her": "client-her",
  "subject-other": "client-other",
};

function attachment(
  id: string,
  options: {
    sent?: boolean;
    storedAt?: Date;
    unfinishedForm?: { changedAt: Date | null };
  } = {},
): CheckInFormAttachment {
  const added = {
    id,
    clientId: "client-her",
    sendId: "send-1",
    kind: "image",
    fileName: "page.jpg",
    sizeBytes: 3,
    storedAt: options.storedAt ?? new Date("2026-12-14T08:00:00.000Z"),
    reference: { storageKey: `client-her/${id}.bin`, keyId: "unit" },
  } as const;

  return options.sent
    ? CheckInFormAttachment.reconstitute({
        ...added,
        formId: "form-1",
        position: 0,
        unfinishedFormChangedAt: null,
      })
    : options.unfinishedForm
      ? CheckInFormAttachment.reconstitute({
          ...CheckInFormAttachment.added(added).toSnapshot(),
          unfinishedFormChangedAt: options.unfinishedForm.changedAt,
        })
      : CheckInFormAttachment.added(added);
}

function createRemove(
  records: CheckInFormAttachment[],
  options: { removedMeanwhile?: boolean } = {},
) {
  const locksHeld = new Set<string>();
  const incidents: { requesterRole: string; attachmentId: string }[] = [];
  const notedChanges: { clientId: string; sendId: string; at: Date }[] = [];

  return {
    records,
    incidents,
    notedChanges,
    locksHeld,
    removeCheckInFormAttachmentUseCase: new RemoveCheckInFormAttachmentUseCase({
      ownClientPort: {
        clientIdOf: async (subject) => CLIENTS[subject] ?? null,
      },
      checkInFormsPort: {
        listSentLocked: async (clientId) => {
          locksHeld.add(clientId);

          return [];
        },
      },
      checkInFormAttachmentsPort: {
        findById: async (id) => {
          if (!locksHeld.has("client-her")) {
            throw new Error("Read without her lock.");
          }

          return (
            records.find((record) => record.toSnapshot().id === id) ?? null
          );
        },
        removeUnsent: async (id) => {
          if (options.removedMeanwhile) {
            return "missing";
          }
          const index = records.findIndex(
            (record) => record.toSnapshot().id === id,
          );
          if (index === -1) {
            return "missing";
          }
          records.splice(index, 1);

          return "removed";
        },
      },
      unfinishedCheckInFormsPort: {
        noteChange: async (change) => {
          notedChanges.push(change);
        },
      },
      attachmentIncidentsPort: {
        attachmentAccessRefused: (incident) => incidents.push(incident),
      },
      clockPort: { now: () => NOW },
    }),
  };
}

function asking(attachmentId: string, requester: Requester) {
  return { attachmentId, requester };
}

describe("RemoveCheckInFormAttachmentUseCase", () => {
  it("removes her unsent file's record and hands its file back to delete", async () => {
    // arrange
    const setup = createRemove([attachment("page")]);

    // act
    const result = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("page", HER),
    );

    // assert
    expect(result).toEqual({
      status: "removed",
      file: { storageKey: "client-her/page.bin", keyId: "unit" },
    });
    expect(setup.records).toEqual([]);
  });

  it("notes the change of the unfinished form that held the removed file", async () => {
    // arrange
    const setup = createRemove([attachment("page")]);

    // act
    await setup.removeCheckInFormAttachmentUseCase.execute(asking("page", HER));

    // assert
    expect(setup.notedChanges).toEqual([
      { clientId: "client-her", sendId: "send-1", at: NOW },
    ]);
  });

  it("notes no change for a removed file no unfinished form holds, so an older send identity never replaces her current one", async () => {
    // arrange
    const setup = createRemove([
      attachment("left-after-a-send", { unfinishedForm: { changedAt: null } }),
    ]);

    // act
    const result = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("left-after-a-send", HER),
    );

    // assert
    expect(result.status).toBe("removed");
    expect(setup.notedChanges).toEqual([]);
  });

  it("takes her lock before reading the attachment", async () => {
    // arrange
    const setup = createRemove([attachment("page")]);

    // act
    const result = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("page", HER),
    );

    // assert
    expect(result.status).toBe("removed");
    expect([...setup.locksHeld]).toEqual(["client-her"]);
  });

  it("answers sent for a file a form carries and changes nothing", async () => {
    // arrange
    const setup = createRemove([attachment("page", { sent: true })]);

    // act
    const result = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("page", HER),
    );

    // assert
    expect(result).toEqual({ status: "sent" });
    expect(setup.records).toHaveLength(1);
    expect(setup.incidents).toEqual([]);
  });

  it("answers another client and the coach not found, records the refusal and removes nothing", async () => {
    // arrange
    const setup = createRemove([attachment("page")]);
    setup.locksHeld.add("client-her");

    // act
    const otherClient = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("page", OTHER_CLIENT),
    );
    const coach = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("page", COACH),
    );

    // assert
    expect([otherClient, coach]).toEqual([
      { status: "not-found" },
      { status: "not-found" },
    ]);
    expect(setup.incidents).toEqual([
      { requesterRole: "CLIENT", attachmentId: "page" },
      { requesterRole: "COACH", attachmentId: "page" },
    ]);
    expect(setup.records).toHaveLength(1);
  });

  it("answers not found when the file was removed after it was read", async () => {
    // arrange
    const setup = createRemove([attachment("page")], {
      removedMeanwhile: true,
    });

    // act
    const result = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("page", HER),
    );

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.notedChanges).toEqual([]);
  });

  it("answers not found for a file already removed or gone after 24 hours, without an incident", async () => {
    // arrange
    const setup = createRemove([
      attachment("old", {
        storedAt: new Date("2026-12-13T10:00:00.000Z"),
        unfinishedForm: { changedAt: null },
      }),
    ]);

    // act
    const expired = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("old", HER),
    );
    const unknown = await setup.removeCheckInFormAttachmentUseCase.execute(
      asking("removed-before", HER),
    );

    // assert
    expect([expired, unknown]).toEqual([
      { status: "not-found" },
      { status: "not-found" },
    ]);
    expect(setup.incidents).toEqual([]);
    expect(setup.records).toHaveLength(1);
    expect(setup.notedChanges).toEqual([]);
  });
});
