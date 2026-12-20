import { describe, expect, it, vi } from "vitest";

import type {
  ListOwnSentCheckInFormsUseCase,
  ReadOwnSentCheckInFormUseCase,
  SentFormMoment,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type {
  ResolvedSession,
  SessionAccount,
} from "~/bounded-contexts/access/public/session";

import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { OwnSentCheckInFormsController } from "./own-sent-check-in-forms-controller.server";

const ANA: SessionAccount = {
  authSubjectId: "user_ana",
  id: "acct_ana",
  role: "CLIENT",
};

const CLIENT_SESSION: ResolvedSession = {
  account: ANA,
  kind: "authenticated",
};

const COACH_SESSION: ResolvedSession = {
  account: { ...ANA, role: "COACH" },
  kind: "authenticated",
};

const ANONYMOUS_SESSION: ResolvedSession = { kind: "anonymous" };

const FORM_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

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

const PAGE_FILE = {
  id: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e",
  kind: "image" as const,
  name: "page-1.jpg",
  sizeBytes: 1_100_000,
};

function createController(
  options: {
    moments?: SentFormMoment[];
    reading?: Awaited<ReturnType<ReadOwnSentCheckInFormUseCase["execute"]>>;
  } = {},
) {
  const execute = vi
    .fn<ListOwnSentCheckInFormsUseCase["execute"]>()
    .mockResolvedValue(options.moments ?? []);
  const readOwnSentCheckInForm = vi
    .fn<ReadOwnSentCheckInFormUseCase["execute"]>()
    .mockResolvedValue(options.reading ?? { status: "not-found" });

  return {
    execute,
    readOwnSentCheckInForm,
    ownSentCheckInFormsController: new OwnSentCheckInFormsController({
      listOwnSentCheckInFormsUseCase: {
        execute,
      } as unknown as ListOwnSentCheckInFormsUseCase,
      readOwnSentCheckInFormUseCase: {
        execute: readOwnSentCheckInForm,
      } as unknown as ReadOwnSentCheckInFormUseCase,
    }),
  };
}

function cacheControlOf(answer: { init?: ResponseInit | null }) {
  return new Headers(answer.init?.headers).get("Cache-Control");
}

describe("OwnSentCheckInFormsController.loadOwnSentCheckInForms", () => {
  it("refuses a signed-out visitor and a coach before reading anything", async () => {
    // arrange
    const { ownSentCheckInFormsController, execute } = createController();

    // act
    const signedOut = await ownSentCheckInFormsController
      .loadOwnSentCheckInForms(
        createRequestArgs({ session: ANONYMOUS_SESSION }),
      )
      .catch((thrown: unknown) => thrown);
    const coach = await ownSentCheckInFormsController
      .loadOwnSentCheckInForms(createRequestArgs({ session: COACH_SESSION }))
      .catch((thrown: unknown) => thrown);

    // assert
    expect((signedOut as Response).status).toBe(302);
    expect((coach as Response).status).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it("presents her sent forms by id and sent moment only", async () => {
    // arrange
    const { ownSentCheckInFormsController, execute } = createController({
      moments: [
        {
          id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
          sentAt: new Date("2026-12-19T16:42:00.000Z"),
        },
      ],
    });

    // act
    const view = await ownSentCheckInFormsController.loadOwnSentCheckInForms(
      createRequestArgs({ session: CLIENT_SESSION }),
    );

    // assert
    expect(view).toEqual({
      forms: [
        {
          id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
          sentAt: "2026-12-19T16:42:00.000Z",
        },
      ],
    });
    expect(execute).toHaveBeenCalledExactlyOnceWith({
      authSubjectId: "user_ana",
    });
  });
});

describe("OwnSentCheckInFormsController.loadOwnSentCheckInForm", () => {
  it("refuses a signed-out visitor and a coach before reading anything", async () => {
    // arrange
    const { ownSentCheckInFormsController, readOwnSentCheckInForm } =
      createController();

    // act
    const signedOut = await ownSentCheckInFormsController
      .loadOwnSentCheckInForm(
        createRequestArgs({ session: ANONYMOUS_SESSION }),
        FORM_ID,
      )
      .catch((thrown: unknown) => thrown);
    const coach = await ownSentCheckInFormsController
      .loadOwnSentCheckInForm(
        createRequestArgs({ session: COACH_SESSION }),
        FORM_ID,
      )
      .catch((thrown: unknown) => thrown);

    // assert
    expect((signedOut as Response).status).toBe(302);
    expect((coach as Response).status).toBe(403);
    expect(readOwnSentCheckInForm).not.toHaveBeenCalled();
  });

  it("presents her form with its sent moment, answers and files, marked not to be stored", async () => {
    // arrange
    const { ownSentCheckInFormsController, readOwnSentCheckInForm } =
      createController({
        reading: {
          status: "form",
          sentAt: new Date("2026-12-19T16:42:00.000Z"),
          answers: PAINFUL_ANSWERS,
          attachments: [PAGE_FILE],
        },
      });

    // act
    const answer = await ownSentCheckInFormsController.loadOwnSentCheckInForm(
      createRequestArgs({ session: CLIENT_SESSION }),
      FORM_ID,
    );

    // assert
    expect(answer.data).toEqual({
      state: "form",
      sentAt: "2026-12-19T16:42:00.000Z",
      answers: PAINFUL_ANSWERS,
      files: [PAGE_FILE],
    });
    expect(answer.init?.status).not.toBe(404);
    expect(cacheControlOf(answer)).toBe("private, no-store");
    expect(readOwnSentCheckInForm).toHaveBeenCalledExactlyOnceWith({
      formId: FORM_ID,
      authSubjectId: "user_ana",
    });
  });

  it("answers 404 for a form the use case does not find, marked not to be stored", async () => {
    // arrange
    const { ownSentCheckInFormsController } = createController({
      reading: { status: "not-found" },
    });

    // act
    const answer = await ownSentCheckInFormsController.loadOwnSentCheckInForm(
      createRequestArgs({ session: CLIENT_SESSION }),
      FORM_ID,
    );

    // assert
    expect(answer.data).toEqual({ state: "not-found" });
    expect(answer.init?.status).toBe(404);
    expect(cacheControlOf(answer)).toBe("private, no-store");
  });

  it.each([[undefined], ["abc"], ["0a1b2c3d"]])(
    "answers 404 for an id that is no identifier without reading anything (%s)",
    async (formId) => {
      // arrange
      const { ownSentCheckInFormsController, readOwnSentCheckInForm } =
        createController();

      // act
      const answer = await ownSentCheckInFormsController.loadOwnSentCheckInForm(
        createRequestArgs({ session: CLIENT_SESSION }),
        formId,
      );

      // assert
      expect(answer.data).toEqual({ state: "not-found" });
      expect(answer.init?.status).toBe(404);
      expect(cacheControlOf(answer)).toBe("private, no-store");
      expect(readOwnSentCheckInForm).not.toHaveBeenCalled();
    },
  );

  it("reads an id written in upper case as the same form", async () => {
    // arrange
    const { ownSentCheckInFormsController, readOwnSentCheckInForm } =
      createController();

    // act
    await ownSentCheckInFormsController.loadOwnSentCheckInForm(
      createRequestArgs({ session: CLIENT_SESSION }),
      "0A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D",
    );

    // assert
    expect(readOwnSentCheckInForm).toHaveBeenCalledExactlyOnceWith({
      formId: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      authSubjectId: "user_ana",
    });
  });
});
