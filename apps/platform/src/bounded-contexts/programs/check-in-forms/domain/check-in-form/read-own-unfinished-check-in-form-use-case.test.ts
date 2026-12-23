import { describe, expect, it } from "vitest";

import type { CheckInFormDraft } from "./check-in-form-answers";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import { ReadOwnUnfinishedCheckInFormUseCase } from "./read-own-unfinished-check-in-form-use-case";
import {
  UNFINISHED_FORM_LIFETIME_MS,
  UnfinishedCheckInForm,
} from "./unfinished-check-in-form";

const NOW = new Date("2026-12-08T12:00:00.000Z");
const CLIENT_ID = "client-her";
const SEND_ID = `${CLIENT_ID}-send-3`;

const ANSWERS: CheckInFormDraft = {
  overallFeeling: 4,
  energy: null,
  sleep: null,
  sessionsDone: 150,
  wentWell: "Kept every session",
  wasHard: "",
  pain: true,
  painWhere: "Left knee",
  painWhen: "On squats",
  nutritionEase: null,
  nutritionComment: "",
  anythingElse: "",
};

type Unsent = { id: string; sendId?: string; storedAt: string };

function unfinishedOf(form: {
  sendId?: string;
  changedAt?: Date;
}): UnfinishedCheckInForm {
  return UnfinishedCheckInForm.reconstitute({
    clientId: CLIENT_ID,
    sendId: form.sendId ?? SEND_ID,
    answers: ANSWERS,
    changedAt: form.changedAt ?? new Date("2026-12-08T11:00:00.000Z"),
  });
}

function attachmentOf(unsent: Unsent): CheckInFormAttachment {
  return CheckInFormAttachment.reconstitute({
    id: unsent.id,
    clientId: CLIENT_ID,
    sendId: unsent.sendId ?? SEND_ID,
    formId: null,
    position: null,
    kind: "image",
    fileName: `${unsent.id}.jpg`,
    sizeBytes: 3,
    storedAt: new Date(unsent.storedAt),
    reference: {
      storageKey: `${CLIENT_ID}/check-in-forms/${unsent.id}.bin`,
      keyId: "unit",
    },
    unfinishedFormChangedAt: null,
  });
}

function createReadOwnUnfinished(
  stored: {
    unfinished?: UnfinishedCheckInForm | null;
    unsent?: readonly Unsent[];
  } = {},
) {
  return new ReadOwnUnfinishedCheckInFormUseCase({
    checkInFormIdsPort: {
      sendIdAfter: ({ clientId, sentForms }) =>
        `${clientId}-send-${sentForms + 1}`,
    },
    unfinishedCheckInFormsPort: {
      findOf: async (clientId) =>
        clientId === CLIENT_ID ? (stored.unfinished ?? null) : null,
    },
    checkInFormAttachmentsPort: {
      listUnsentOf: async (clientId) =>
        clientId === CLIENT_ID ? (stored.unsent ?? []).map(attachmentOf) : [],
    },
  });
}

const READING_HER_THIRD = { clientId: CLIENT_ID, sentForms: 2, now: NOW };

describe("ReadOwnUnfinishedCheckInFormUseCase", () => {
  it("gives the send identity of her next form and no unfinished form when she has none", async () => {
    // arrange
    const readOwnUnfinished = createReadOwnUnfinished({
      unsent: [{ id: "file-1", storedAt: "2026-12-08T10:00:00.000Z" }],
    });

    // act
    const reading = await readOwnUnfinished.execute(READING_HER_THIRD);

    // assert
    expect(reading).toEqual({ sendId: SEND_ID, unfinished: null });
  });

  it("gives her kept answers and the files she added under the same send identity", async () => {
    // arrange
    const readOwnUnfinished = createReadOwnUnfinished({
      unfinished: unfinishedOf({}),
      unsent: [{ id: "file-1", storedAt: "2026-12-08T10:00:00.000Z" }],
    });

    // act
    const reading = await readOwnUnfinished.execute(READING_HER_THIRD);

    // assert
    expect(reading).toEqual({
      sendId: SEND_ID,
      unfinished: {
        answers: ANSWERS,
        files: [
          { id: "file-1", kind: "image", name: "file-1.jpg", sizeBytes: 3 },
        ],
      },
    });
  });

  it("gives no unfinished form when hers is kept under another send identity", async () => {
    // arrange
    const readOwnUnfinished = createReadOwnUnfinished({
      unfinished: unfinishedOf({ sendId: `${CLIENT_ID}-send-2` }),
    });

    // act
    const reading = await readOwnUnfinished.execute(READING_HER_THIRD);

    // assert
    expect(reading).toEqual({ sendId: SEND_ID, unfinished: null });
  });

  it("gives no unfinished form once 30 days have passed since its last change, before any clean-up", async () => {
    // arrange
    const readOwnUnfinished = createReadOwnUnfinished({
      unfinished: unfinishedOf({
        changedAt: new Date(NOW.getTime() - UNFINISHED_FORM_LIFETIME_MS),
      }),
      unsent: [{ id: "file-1", storedAt: "2026-12-08T10:00:00.000Z" }],
    });

    // act
    const reading = await readOwnUnfinished.execute(READING_HER_THIRD);

    // assert
    expect(reading.unfinished).toBeNull();
  });

  it("leaves out files of another send identity and files that are gone, and keeps the rest oldest first", async () => {
    // arrange
    const readOwnUnfinished = createReadOwnUnfinished({
      unfinished: unfinishedOf({}),
      unsent: [
        { id: "gone", storedAt: "2026-12-06T10:00:00.000Z" },
        { id: "oldest", storedAt: "2026-12-08T09:00:00.000Z" },
        {
          id: "earlier-form",
          sendId: `${CLIENT_ID}-send-2`,
          storedAt: "2026-12-08T10:00:00.000Z",
        },
        { id: "newest", storedAt: "2026-12-08T11:00:00.000Z" },
      ],
    });

    // act
    const reading = await readOwnUnfinished.execute(READING_HER_THIRD);

    // assert
    expect(reading.unfinished?.files.map(({ id }) => id)).toEqual([
      "oldest",
      "newest",
    ]);
  });
});
