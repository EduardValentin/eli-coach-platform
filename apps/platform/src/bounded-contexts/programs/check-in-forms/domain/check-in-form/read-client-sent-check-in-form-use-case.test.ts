import { describe, expect, it, vi } from "vitest";

import { CheckInForm } from "./check-in-form";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import { ReadClientSentCheckInFormUseCase } from "./read-client-sent-check-in-form-use-case";

const SENT_AT = new Date("2026-12-08T16:42:00.000Z");

const ANSWERS = {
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
  nutritionComment: null,
  anythingElse: null,
};

const FORM = CheckInForm.reconstitute({
  id: "form-1",
  clientId: "client-ana",
  programId: "program-1",
  sendId: "send-1",
  sentAt: SENT_AT,
  planWeek: 1,
  weeklyCallId: null,
  answers: ANSWERS,
});

function sentAttachment(
  fileName: string,
  position: number,
): CheckInFormAttachment {
  return CheckInFormAttachment.reconstitute({
    id: `attachment-${position}`,
    clientId: "client-ana",
    sendId: "send-1",
    formId: "form-1",
    position,
    kind: "pdf",
    fileName,
    sizeBytes: 1200,
    storedAt: SENT_AT,
    reference: { storageKey: `private/${position}`, keyId: "key-1" },
    unfinishedFormChangedAt: null,
  });
}

function createUseCase() {
  const listOfForm = vi
    .fn<CheckInFormAttachmentsPort["listOfForm"]>()
    .mockResolvedValue([
      sentAttachment("week-2.pdf", 0),
      sentAttachment("week-1.pdf", 1),
    ]);

  return {
    listOfForm,
    readClientSentCheckInFormUseCase: new ReadClientSentCheckInFormUseCase({
      checkInFormsPort: {
        findById: async (formId) => (formId === "form-1" ? FORM : null),
      },
      checkInFormAttachmentsPort: { listOfForm },
    }),
  };
}

describe("ReadClientSentCheckInFormUseCase", () => {
  it("reads the client's form with its answers and its files in the order sent", async () => {
    // arrange
    const { readClientSentCheckInFormUseCase, listOfForm } = createUseCase();

    // act
    const reading = await readClientSentCheckInFormUseCase.execute({
      clientId: "client-ana",
      formId: "form-1",
    });

    // assert
    expect(reading).toEqual({
      status: "form",
      sentAt: SENT_AT,
      answers: ANSWERS,
      attachments: [
        {
          id: "attachment-0",
          kind: "pdf",
          name: "week-2.pdf",
          sizeBytes: 1200,
        },
        {
          id: "attachment-1",
          kind: "pdf",
          name: "week-1.pdf",
          sizeBytes: 1200,
        },
      ],
    });
    expect(listOfForm).toHaveBeenCalledExactlyOnceWith("form-1");
  });

  it.each([
    {
      name: "a form nobody sent",
      query: { clientId: "client-ana", formId: "form-unknown" },
    },
    {
      name: "a form of another client",
      query: { clientId: "client-maria", formId: "form-1" },
    },
  ])(
    "answers not found for $name and reads none of its files",
    async ({ query }) => {
      // arrange
      const { readClientSentCheckInFormUseCase, listOfForm } = createUseCase();

      // act
      const reading = await readClientSentCheckInFormUseCase.execute(query);

      // assert
      expect(reading).toEqual({ status: "not-found" });
      expect(listOfForm).not.toHaveBeenCalled();
    },
  );
});
