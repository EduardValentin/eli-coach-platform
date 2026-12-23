import { describe, expect, it, vi } from "vitest";

import type { CheckInFormDraft } from "./check-in-form-answers";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import type { SentForm } from "./form-turn";
import { KeepUnfinishedCheckInFormUseCase } from "./keep-unfinished-check-in-form-use-case";
import type { PublishedProgram } from "./published-program-port";
import { UnfinishedCheckInForm } from "./unfinished-check-in-form";

const PROGRAM: PublishedProgram = {
  programId: "program-1",
  dayOne: new Date("2026-12-04T12:00:00.000Z"),
};
const NOW = new Date("2026-12-08T12:00:00.000Z");
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const SENT_FORM: SentForm = {
  id: "form-1",
  sendId: "send-1",
  weeklyCallId: "call-7-dec",
  planWeek: 1,
  sentAt: new Date("2026-12-05T12:00:00.000Z"),
};
const DRAFT: CheckInFormDraft = {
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

function createKeepUnfinishedCheckInForm(
  facts: {
    clientId?: string | null;
    coachingEnded?: boolean;
    program?: PublishedProgram | null;
    sentForms?: SentForm[];
    stored?: { sendId: string; changedAt: Date };
    files?: { id: string; sendId: string }[];
  } = {},
) {
  const kept: UnfinishedCheckInForm[] = [];
  const removedForms: string[] = [];
  const removedFiles: string[] = [];
  const files = (facts.files ?? []).map(({ id, sendId }) =>
    CheckInFormAttachment.reconstitute({
      id,
      clientId: "client-1",
      sendId,
      formId: null,
      position: null,
      kind: "pdf",
      fileName: `${id}.pdf`,
      sizeBytes: 1,
      storedAt: new Date("2026-11-01T12:00:00.000Z"),
      reference: { storageKey: `client-1/${id}.bin`, keyId: "unit" },
      unfinishedFormChangedAt: facts.stored?.changedAt ?? null,
    }),
  );
  const listSentLocked = vi.fn(async () => facts.sentForms ?? []);

  return {
    kept,
    removedForms,
    removedFiles,
    listSentLocked,
    keepUnfinishedCheckInFormUseCase: new KeepUnfinishedCheckInFormUseCase({
      ownClientPort: {
        clientIdOf: async () =>
          facts.clientId === undefined ? "client-1" : facts.clientId,
      },
      coachingEndedPort: { hasEnded: async () => facts.coachingEnded ?? false },
      publishedProgramPort: {
        findFor: async () =>
          facts.program === undefined ? PROGRAM : facts.program,
      },
      checkInFormsPort: { listSentLocked },
      checkInFormIdsPort: {
        sendIdAfter: ({ clientId, sentForms }) =>
          `${clientId}-send-${sentForms + 1}`,
      },
      unfinishedCheckInFormsPort: {
        findOf: async (clientId) =>
          facts.stored
            ? UnfinishedCheckInForm.reconstitute({
                clientId,
                sendId: facts.stored.sendId,
                answers: DRAFT,
                changedAt: facts.stored.changedAt,
              })
            : null,
        removeOf: async (clientId) => {
          removedForms.push(clientId);
        },
        keep: async (form) => {
          kept.push(form);
        },
      },
      checkInFormAttachmentsPort: {
        listUnsentOf: async () => files,
        removeUnsent: async (id) => {
          removedFiles.push(id);

          return "removed";
        },
      },
      clockPort: { now: () => NOW },
    }),
  };
}

function keeping(sendId: string) {
  return { authSubjectId: "subject-1", sendId, draft: DRAFT };
}

describe("KeepUnfinishedCheckInFormUseCase", () => {
  it("keeps her answers under the send identity of her next form, changed now", async () => {
    // arrange
    const { keepUnfinishedCheckInFormUseCase, kept, listSentLocked } =
      createKeepUnfinishedCheckInForm({ sentForms: [SENT_FORM] });

    // act
    const result = await keepUnfinishedCheckInFormUseCase.execute(
      keeping("client-1-send-2"),
    );

    // assert
    expect(result).toEqual({ status: "kept", droppedFiles: [] });
    expect(listSentLocked).toHaveBeenCalledExactlyOnceWith("client-1");
    expect(kept.map((form) => form.toSnapshot())).toEqual([
      {
        clientId: "client-1",
        sendId: "client-1-send-2",
        answers: DRAFT,
        changedAt: NOW,
      },
    ]);
  });

  it.each([
    ["a sent form's", "client-1-send-1"],
    ["any other", "client-2-send-2"],
  ])(
    "answers already sent for %s send identity and keeps nothing",
    async (_case, sendId) => {
      // arrange
      const { keepUnfinishedCheckInFormUseCase, kept } =
        createKeepUnfinishedCheckInForm({ sentForms: [SENT_FORM] });

      // act
      const result = await keepUnfinishedCheckInFormUseCase.execute(
        keeping(sendId),
      );

      // assert
      expect(result).toEqual({ status: "already-sent" });
      expect(kept).toEqual([]);
    },
  );

  it.each([
    ["no-client", { clientId: null }],
    ["coaching-ended", { coachingEnded: true }],
    ["no-form", { program: null }],
  ] as const)("answers %s and keeps nothing", async (status, facts) => {
    // arrange
    const { keepUnfinishedCheckInFormUseCase, kept, listSentLocked } =
      createKeepUnfinishedCheckInForm(facts);

    // act
    const result = await keepUnfinishedCheckInFormUseCase.execute(
      keeping("client-1-send-1"),
    );

    // assert
    expect(result).toEqual({ status });
    expect(kept).toEqual([]);
    expect(listSentLocked).not.toHaveBeenCalled();
  });

  it("ends her form whose 30 days have passed, with its files, before keeping her new answers, and hands their files back", async () => {
    // arrange
    const setup = createKeepUnfinishedCheckInForm({
      stored: {
        sendId: "client-1-send-1",
        changedAt: new Date(NOW.getTime() - THIRTY_DAYS_MS),
      },
      files: [
        { id: "of-the-gone-form", sendId: "client-1-send-1" },
        { id: "of-an-earlier-form", sendId: "client-1-send-0" },
      ],
    });

    // act
    const result = await setup.keepUnfinishedCheckInFormUseCase.execute(
      keeping("client-1-send-1"),
    );

    // assert
    expect(result).toEqual({
      status: "kept",
      droppedFiles: [
        { storageKey: "client-1/of-the-gone-form.bin", keyId: "unit" },
      ],
    });
    expect(setup.removedForms).toEqual(["client-1"]);
    expect(setup.removedFiles).toEqual(["of-the-gone-form"]);
    expect(setup.kept.map((form) => form.toSnapshot().answers)).toEqual([
      DRAFT,
    ]);
  });

  it("leaves her form and its files alone a millisecond before its 30 days pass", async () => {
    // arrange
    const setup = createKeepUnfinishedCheckInForm({
      stored: {
        sendId: "client-1-send-1",
        changedAt: new Date(NOW.getTime() - THIRTY_DAYS_MS + 1),
      },
      files: [{ id: "kept-file", sendId: "client-1-send-1" }],
    });

    // act
    const result = await setup.keepUnfinishedCheckInFormUseCase.execute(
      keeping("client-1-send-1"),
    );

    // assert
    expect(result).toEqual({ status: "kept", droppedFiles: [] });
    expect(setup.removedForms).toEqual([]);
    expect(setup.removedFiles).toEqual([]);
  });

  it("drops pain where and when she said no pain", async () => {
    // arrange
    const { keepUnfinishedCheckInFormUseCase, kept } =
      createKeepUnfinishedCheckInForm();

    // act
    await keepUnfinishedCheckInFormUseCase.execute({
      ...keeping("client-1-send-1"),
      draft: { ...DRAFT, pain: false },
    });

    // assert
    expect(kept[0]?.toSnapshot().answers).toEqual({
      ...DRAFT,
      pain: false,
      painWhere: "",
      painWhen: "",
    });
  });
});
