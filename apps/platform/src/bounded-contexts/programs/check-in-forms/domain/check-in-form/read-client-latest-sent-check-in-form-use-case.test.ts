import { describe, expect, it, vi } from "vitest";

import { CheckInForm, type SentFormForCoach } from "./check-in-form";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import { ReadClientLatestSentCheckInFormUseCase } from "./read-client-latest-sent-check-in-form-use-case";

const SENT_AT = new Date("2026-12-22T16:42:00.000Z");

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

const LATEST_FORM = CheckInForm.reconstitute({
  id: "form-2",
  clientId: "client-ana",
  programId: "program-1",
  sendId: "send-2",
  sentAt: SENT_AT,
  planWeek: 3,
  weeklyCallId: null,
  answers: ANSWERS,
});

const LISTED_FORMS: SentFormForCoach[] = [
  { id: "form-2", sentAt: SENT_AT, coachOpenedAt: null, pain: true },
  {
    id: "form-1",
    sentAt: new Date("2026-12-08T16:42:00.000Z"),
    coachOpenedAt: null,
    pain: false,
  },
];

function sentAttachment(
  fileName: string,
  position: number,
): CheckInFormAttachment {
  return CheckInFormAttachment.reconstitute({
    id: `attachment-${position}`,
    clientId: "client-ana",
    sendId: "send-2",
    formId: "form-2",
    position,
    kind: "pdf",
    fileName,
    sizeBytes: 1200,
    storedAt: SENT_AT,
    reference: { storageKey: `private/${position}`, keyId: "key-1" },
    unfinishedFormChangedAt: null,
  });
}

function createUseCase(listedForms: SentFormForCoach[]) {
  const listSentForCoach = vi
    .fn<CheckInFormsPort["listSentForCoach"]>()
    .mockResolvedValue(listedForms);
  const listOfForm = vi
    .fn<CheckInFormAttachmentsPort["listOfForm"]>()
    .mockResolvedValue([
      sentAttachment("week-2.pdf", 0),
      sentAttachment("week-1.pdf", 1),
    ]);

  return {
    listSentForCoach,
    listOfForm,
    readClientLatestSentCheckInFormUseCase:
      new ReadClientLatestSentCheckInFormUseCase({
        clientTimeZonePort: {
          timeZoneOf: async (clientId) =>
            clientId === "client-ana" ? "Europe/Bucharest" : null,
        },
        checkInFormsPort: {
          listSentForCoach,
          findById: async (formId) =>
            formId === "form-2" ? LATEST_FORM : null,
        },
        checkInFormAttachmentsPort: { listOfForm },
      }),
  };
}

describe("ReadClientLatestSentCheckInFormUseCase", () => {
  it("answers unknown client without listing any forms", async () => {
    // arrange
    const { readClientLatestSentCheckInFormUseCase, listSentForCoach } =
      createUseCase(LISTED_FORMS);

    // act
    const reading = await readClientLatestSentCheckInFormUseCase.execute({
      clientId: "client-unknown",
    });

    // assert
    expect(reading).toEqual({ status: "unknown-client" });
    expect(listSentForCoach).not.toHaveBeenCalled();
  });

  it("answers none sent for a client who has sent no form", async () => {
    // arrange
    const { readClientLatestSentCheckInFormUseCase, listOfForm } =
      createUseCase([]);

    // act
    const reading = await readClientLatestSentCheckInFormUseCase.execute({
      clientId: "client-ana",
    });

    // assert
    expect(reading).toEqual({ status: "none-sent" });
    expect(listOfForm).not.toHaveBeenCalled();
  });

  it("reads the first listed form with its answers and its files in the order sent", async () => {
    // arrange
    const {
      readClientLatestSentCheckInFormUseCase,
      listSentForCoach,
      listOfForm,
    } = createUseCase(LISTED_FORMS);

    // act
    const reading = await readClientLatestSentCheckInFormUseCase.execute({
      clientId: "client-ana",
    });

    // assert
    expect(reading).toEqual({
      status: "form",
      formId: "form-2",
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
    expect(listSentForCoach).toHaveBeenCalledExactlyOnceWith("client-ana");
    expect(listOfForm).toHaveBeenCalledExactlyOnceWith("form-2");
  });
});
