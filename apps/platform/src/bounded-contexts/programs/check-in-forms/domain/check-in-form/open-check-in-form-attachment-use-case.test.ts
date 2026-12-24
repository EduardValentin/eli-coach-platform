import { describe, expect, it } from "vitest";

import type { Requester } from "./attachment-incidents-port";
import {
  type AttachmentKind,
  CheckInFormAttachment,
} from "./check-in-form-attachment";
import { OpenCheckInFormAttachmentUseCase } from "./open-check-in-form-attachment-use-case";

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
  options: { kind?: AttachmentKind; storedAt?: Date; sent?: boolean } = {},
): CheckInFormAttachment {
  const added = {
    id,
    clientId: "client-her",
    sendId: "send-1",
    kind: options.kind ?? "image",
    fileName: "page.jpg",
    sizeBytes: 3,
    storedAt: options.storedAt ?? new Date("2026-12-14T08:00:00.000Z"),
    reference: { storageKey: `client-her/${id}.bin`, keyId: "unit" },
  };

  return CheckInFormAttachment.reconstitute({
    ...added,
    formId: options.sent ? "form-1" : null,
    position: options.sent ? 0 : null,
    unfinishedFormChangedAt: null,
  });
}

function createOpen(
  records: CheckInFormAttachment[],
  files: Record<string, Uint8Array> = {},
) {
  const incidents: { requesterRole: string; attachmentId: string }[] = [];
  const subjectsLookedUp: string[] = [];

  return {
    incidents,
    subjectsLookedUp,
    openCheckInFormAttachmentUseCase: new OpenCheckInFormAttachmentUseCase({
      ownClientPort: {
        clientIdOf: async (subject) => {
          subjectsLookedUp.push(subject);

          return CLIENTS[subject] ?? null;
        },
      },
      checkInFormAttachmentsPort: {
        findById: async (id) =>
          records.find((record) => record.toSnapshot().id === id) ?? null,
      },
      checkInFormAttachmentStorePort: {
        open: async ({ storageKey }) => files[storageKey] ?? null,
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

describe("OpenCheckInFormAttachmentUseCase", () => {
  it("opens her own unsent photo and her own sent PDF", async () => {
    // arrange
    const setup = createOpen(
      [attachment("photo"), attachment("pdf", { kind: "pdf", sent: true })],
      {
        "client-her/photo.bin": new Uint8Array([1]),
        "client-her/pdf.bin": new Uint8Array([2]),
      },
    );

    // act
    const photo = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("photo", HER),
    );
    const pdf = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("pdf", HER),
    );

    // assert
    expect(photo).toEqual({
      status: "opened",
      kind: "image",
      fileName: "page.jpg",
      bytes: new Uint8Array([1]),
    });
    expect(pdf).toEqual({
      status: "opened",
      kind: "pdf",
      fileName: "page.jpg",
      bytes: new Uint8Array([2]),
    });
    expect(setup.incidents).toEqual([]);
  });

  it("answers not found for an id nobody has, without an incident", async () => {
    // arrange
    const setup = createOpen([]);

    // act
    const result = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("nobody", HER),
    );

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.incidents).toEqual([]);
  });

  it("answers not found for her own file with no unfinished form 24 hours after she added it, without an incident", async () => {
    // arrange
    const setup = createOpen(
      [attachment("old", { storedAt: new Date("2026-12-13T10:00:00.000Z") })],
      { "client-her/old.bin": new Uint8Array([1]) },
    );

    // act
    const result = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("old", HER),
    );

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.incidents).toEqual([]);
  });

  it("answers another client not found and records the refusal with her role and the id", async () => {
    // arrange
    const setup = createOpen([attachment("hers")], {
      "client-her/hers.bin": new Uint8Array([1]),
    });

    // act
    const result = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("hers", OTHER_CLIENT),
    );

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.incidents).toEqual([
      { requesterRole: "CLIENT", attachmentId: "hers" },
    ]);
  });

  it("opens a sent file for the coach without looking up a client, and without an incident", async () => {
    // arrange
    const setup = createOpen([attachment("sent", { sent: true })], {
      "client-her/sent.bin": new Uint8Array([2]),
    });

    // act
    const result = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("sent", COACH),
    );

    // assert
    expect(result).toEqual({
      status: "opened",
      kind: "image",
      fileName: "page.jpg",
      bytes: new Uint8Array([2]),
    });
    expect(setup.subjectsLookedUp).toEqual([]);
    expect(setup.incidents).toEqual([]);
  });

  it("answers the coach not found for an unsent file, and records the refusal", async () => {
    // arrange
    const setup = createOpen([attachment("unsent")], {
      "client-her/unsent.bin": new Uint8Array([1]),
    });

    // act
    const result = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("unsent", COACH),
    );

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.incidents).toEqual([
      { requesterRole: "COACH", attachmentId: "unsent" },
    ]);
  });

  it("answers the coach not found for an expired unsent file, without an incident", async () => {
    // arrange
    const setup = createOpen(
      [attachment("old", { storedAt: new Date("2026-12-13T10:00:00.000Z") })],
      { "client-her/old.bin": new Uint8Array([1]) },
    );

    // act
    const result = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("old", COACH),
    );

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.incidents).toEqual([]);
  });

  it("answers not found when the record's file is missing", async () => {
    // arrange
    const setup = createOpen([attachment("lost")]);

    // act
    const result = await setup.openCheckInFormAttachmentUseCase.execute(
      asking("lost", HER),
    );

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(setup.incidents).toEqual([]);
  });
});
