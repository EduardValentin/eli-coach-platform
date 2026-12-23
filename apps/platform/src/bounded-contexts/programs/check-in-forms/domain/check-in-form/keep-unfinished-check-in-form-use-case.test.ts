import { describe, expect, it, vi } from "vitest";

import type { CheckInFormDraft } from "./check-in-form-answers";
import type { SentForm } from "./form-turn";
import { KeepUnfinishedCheckInFormUseCase } from "./keep-unfinished-check-in-form-use-case";
import type { PublishedProgram } from "./published-program-port";
import type { UnfinishedCheckInForm } from "./unfinished-check-in-form";

const PROGRAM: PublishedProgram = {
  programId: "program-1",
  dayOne: new Date("2026-12-04T12:00:00.000Z"),
};
const NOW = new Date("2026-12-08T12:00:00.000Z");
const SENT_FORM: SentForm = {
  sendId: "send-1",
  weeklyCallId: "call-7-dec",
  planWeek: 1,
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
  } = {},
) {
  const kept: UnfinishedCheckInForm[] = [];
  const listSentLocked = vi.fn(async () => facts.sentForms ?? []);

  return {
    kept,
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
        keep: async (form) => {
          kept.push(form);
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
    expect(result).toEqual({ status: "kept" });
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
