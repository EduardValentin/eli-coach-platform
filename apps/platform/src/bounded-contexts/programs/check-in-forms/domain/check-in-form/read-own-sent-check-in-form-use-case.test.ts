import { describe, expect, it, vi } from "vitest";

import { CheckInForm } from "./check-in-form";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import type { FormIncidentsPort } from "./form-incidents-port";
import { ReadOwnSentCheckInFormUseCase } from "./read-own-sent-check-in-form-use-case";

const CLIENTS: Record<string, string> = {
  "subject-her": "client-her",
  "subject-other": "client-other",
};

const SENT_AT = new Date("2026-12-19T16:42:00.000Z");

const PAINFUL_ANSWERS = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: 3,
  wentWell: "Hit every squat.",
  wasHard: "Early mornings.",
  pain: true,
  painWhere: "Left knee",
  painWhen: "Going downstairs",
  nutritionEase: 2,
  nutritionComment: "Too much bread.",
  anythingElse: "Away next week.",
};

const FORM = CheckInForm.reconstitute({
  id: "form-1",
  clientId: "client-her",
  programId: "program-1",
  sendId: "send-1",
  sentAt: SENT_AT,
  planWeek: 3,
  weeklyCallId: null,
  answers: PAINFUL_ANSWERS,
});

function sentAttachment(file: {
  id: string;
  kind: "image" | "pdf";
  fileName: string;
  sizeBytes: number;
  position: number;
}): CheckInFormAttachment {
  return CheckInFormAttachment.reconstitute({
    ...file,
    clientId: "client-her",
    sendId: "send-1",
    formId: "form-1",
    storedAt: new Date("2026-12-19T16:30:00.000Z"),
    reference: { storageKey: `private/${file.id}`, keyId: "key-1" },
    unfinishedFormChangedAt: null,
  });
}

const ATTACHMENTS = [
  sentAttachment({
    id: "attachment-1",
    kind: "image",
    fileName: "page-1.jpg",
    sizeBytes: 1_100_000,
    position: 0,
  }),
  sentAttachment({
    id: "attachment-2",
    kind: "pdf",
    fileName: "week-1.pdf",
    sizeBytes: 2_400_000,
    position: 1,
  }),
];

function createUseCase() {
  const incidents: Parameters<FormIncidentsPort["formAccessRefused"]>[0][] = [];
  const listOfForm = vi
    .fn<(formId: string) => Promise<CheckInFormAttachment[]>>()
    .mockResolvedValue(ATTACHMENTS);

  return {
    incidents,
    listOfForm,
    readOwnSentCheckInFormUseCase: new ReadOwnSentCheckInFormUseCase({
      ownClientPort: {
        clientIdOf: async (subject) => CLIENTS[subject] ?? null,
      },
      checkInFormsPort: {
        findById: async (formId) => (formId === "form-1" ? FORM : null),
      },
      checkInFormAttachmentsPort: { listOfForm },
      formIncidentsPort: {
        formAccessRefused: (incident) => incidents.push(incident),
      },
    }),
  };
}

describe("ReadOwnSentCheckInFormUseCase", () => {
  it("reads her own form with its answers and its files in their order", async () => {
    // arrange
    const { readOwnSentCheckInFormUseCase, incidents, listOfForm } =
      createUseCase();

    // act
    const reading = await readOwnSentCheckInFormUseCase.execute({
      formId: "form-1",
      authSubjectId: "subject-her",
    });

    // assert
    expect(reading).toEqual({
      status: "form",
      sentAt: SENT_AT,
      answers: PAINFUL_ANSWERS,
      attachments: [
        {
          id: "attachment-1",
          kind: "image",
          name: "page-1.jpg",
          sizeBytes: 1_100_000,
        },
        {
          id: "attachment-2",
          kind: "pdf",
          name: "week-1.pdf",
          sizeBytes: 2_400_000,
        },
      ],
    });
    expect(listOfForm).toHaveBeenCalledExactlyOnceWith("form-1");
    expect(incidents).toEqual([]);
  });

  it("answers not found for an id that matches no form and records nothing", async () => {
    // arrange
    const { readOwnSentCheckInFormUseCase, incidents, listOfForm } =
      createUseCase();

    // act
    const reading = await readOwnSentCheckInFormUseCase.execute({
      formId: "form-unknown",
      authSubjectId: "subject-her",
    });

    // assert
    expect(reading).toEqual({ status: "not-found" });
    expect(incidents).toEqual([]);
    expect(listOfForm).not.toHaveBeenCalled();
  });

  it("answers not found for another client's form, records the refusal by role and form id, and reads none of its files", async () => {
    // arrange
    const { readOwnSentCheckInFormUseCase, incidents, listOfForm } =
      createUseCase();

    // act
    const reading = await readOwnSentCheckInFormUseCase.execute({
      formId: "form-1",
      authSubjectId: "subject-other",
    });

    // assert
    expect(reading).toEqual({ status: "not-found" });
    expect(incidents).toEqual([{ requesterRole: "CLIENT", formId: "form-1" }]);
    expect(listOfForm).not.toHaveBeenCalled();
  });

  it("answers not found and records the refusal for an account that is no client", async () => {
    // arrange
    const { readOwnSentCheckInFormUseCase, incidents, listOfForm } =
      createUseCase();

    // act
    const reading = await readOwnSentCheckInFormUseCase.execute({
      formId: "form-1",
      authSubjectId: "subject-nobody",
    });

    // assert
    expect(reading).toEqual({ status: "not-found" });
    expect(incidents).toEqual([{ requesterRole: "CLIENT", formId: "form-1" }]);
    expect(listOfForm).not.toHaveBeenCalled();
  });
});
