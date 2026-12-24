import { describe, expect, it, vi } from "vitest";

import type { ResolvedSession } from "~/bounded-contexts/access/public/session";
import {
  CalendarDay,
  type FormExpectation,
  type ReadClientCheckInFormsUseCase,
  type ReadClientSentCheckInFormUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { CoachCheckInFormsController } from "./coach-check-in-forms-controller.server";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const FORM_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const OPENED_FORM_ID = "1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e";

const COACH_SESSION: ResolvedSession = {
  account: { authSubjectId: "user_eli", id: "acct_eli", role: "COACH" },
  kind: "authenticated",
};
const CLIENT_SESSION: ResolvedSession = {
  account: { authSubjectId: "user_ana", id: "acct_ana", role: "CLIENT" },
  kind: "authenticated",
};
const ANONYMOUS_SESSION: ResolvedSession = { kind: "anonymous" };

const ANSWERS = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: 3,
  wentWell: "Hit every squat.",
  wasHard: "Early mornings.",
  pain: false,
  painWhere: null,
  painWhen: null,
  nutritionEase: 2,
  nutritionComment: null,
  anythingElse: null,
};

const PAGE_FILE = {
  id: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e",
  kind: "image" as const,
  name: "page-1.jpg",
  sizeBytes: 1_100_000,
};

const FORM_READING = {
  status: "form" as const,
  sentAt: new Date("2026-12-08T16:42:00.000Z"),
  answers: ANSWERS,
  attachments: [PAGE_FILE],
};

type FormsReading = Awaited<
  ReturnType<ReadClientCheckInFormsUseCase["execute"]>
>;

function readingWith(expectation: FormExpectation): FormsReading {
  return {
    status: "forms",
    forms: [
      {
        id: FORM_ID,
        sentAt: new Date("2026-12-08T16:42:00.000Z"),
        coachOpenedAt: null,
        pain: true,
      },
      {
        id: OPENED_FORM_ID,
        sentAt: new Date("2026-11-24T10:00:00.000Z"),
        coachOpenedAt: new Date("2026-11-25T08:00:00.000Z"),
        pain: false,
      },
    ],
    expectation,
  };
}

function createController(
  reading: FormsReading = readingWith({ status: "nothing-due" }),
) {
  const readForms = vi
    .fn<ReadClientCheckInFormsUseCase["execute"]>()
    .mockResolvedValue(reading);

  const readForm = vi
    .fn<ReadClientSentCheckInFormUseCase["execute"]>()
    .mockResolvedValue(FORM_READING);

  return {
    readForm,
    readForms,
    coachCheckInFormsController: new CoachCheckInFormsController({
      readClientCheckInFormsUseCase: {
        execute: readForms,
      } as unknown as ReadClientCheckInFormsUseCase,
      readClientSentCheckInFormUseCase: {
        execute: readForm,
      } as unknown as ReadClientSentCheckInFormUseCase,
    }),
  };
}

describe("CoachCheckInFormsController.loadClientCheckInForms", () => {
  it("refuses a signed-out visitor and a client before reading anything", async () => {
    // arrange
    const { coachCheckInFormsController, readForms } = createController();

    // act
    const refusals = await Promise.all(
      [ANONYMOUS_SESSION, CLIENT_SESSION].map((session) =>
        coachCheckInFormsController
          .loadClientCheckInForms(createRequestArgs({ session }), CLIENT_ID)
          .catch((thrown: unknown) => thrown),
      ),
    );

    // assert
    expect(refusals.map((refusal) => (refusal as Response).status)).toEqual([
      302, 403,
    ]);
    expect(readForms).not.toHaveBeenCalled();
  });

  it("answers 404 for an id that is no identifier without reading anything", async () => {
    // arrange
    const { coachCheckInFormsController, readForms } = createController();

    // act
    const loading = coachCheckInFormsController.loadClientCheckInForms(
      createRequestArgs({ session: COACH_SESSION }),
      "client-1",
    );

    // assert
    await expect(loading).rejects.toMatchObject({ status: 404 });
    expect(readForms).not.toHaveBeenCalled();
  });

  it("answers 404 for a client nobody knows", async () => {
    // arrange
    const { coachCheckInFormsController } = createController({
      status: "unknown-client",
    });

    // act
    const loading = coachCheckInFormsController.loadClientCheckInForms(
      createRequestArgs({ session: COACH_SESSION }),
      CLIENT_ID,
    );

    // assert
    await expect(loading).rejects.toMatchObject({ status: 404 });
  });

  it.each<{ expectation: FormExpectation; presented: object }>([
    {
      expectation: { status: "nothing-due" },
      presented: { status: "nothing-due" },
    },
    {
      expectation: { status: "awaiting-program" },
      presented: { status: "awaiting-program" },
    },
    {
      expectation: {
        status: "first-due-on",
        day: CalendarDay.of(2027, 1, 7),
      },
      presented: { status: "first-due-on", day: "2027-01-07" },
    },
    {
      expectation: { status: "due-since", day: CalendarDay.of(2026, 12, 22) },
      presented: { status: "due-since", day: "2026-12-22" },
    },
  ])(
    "presents her forms by id, sent moment and marks, with $presented",
    async ({ expectation, presented }) => {
      // arrange
      const { coachCheckInFormsController, readForms } = createController(
        readingWith(expectation),
      );

      // act
      const view = await coachCheckInFormsController.loadClientCheckInForms(
        createRequestArgs({ session: COACH_SESSION }),
        CLIENT_ID,
      );

      // assert
      expect(view).toEqual({
        forms: [
          {
            id: FORM_ID,
            sentAt: "2026-12-08T16:42:00.000Z",
            isNew: true,
            reportsPain: true,
          },
          {
            id: OPENED_FORM_ID,
            sentAt: "2026-11-24T10:00:00.000Z",
            isNew: false,
            reportsPain: false,
          },
        ],
        expectation: presented,
      });
      expect(readForms).toHaveBeenCalledExactlyOnceWith({
        clientId: CLIENT_ID,
      });
    },
  );
});

describe("CoachCheckInFormsController.loadClientCheckInForm", () => {
  it("refuses a signed-out visitor and a client before reading anything", async () => {
    // arrange
    const { coachCheckInFormsController, readForm } = createController();

    // act
    const refusals = await Promise.all(
      [ANONYMOUS_SESSION, CLIENT_SESSION].map((session) =>
        coachCheckInFormsController
          .loadClientCheckInForm(createRequestArgs({ session }), {
            clientId: CLIENT_ID,
            formId: FORM_ID,
          })
          .catch((thrown: unknown) => thrown),
      ),
    );

    // assert
    expect(refusals.map((refusal) => (refusal as Response).status)).toEqual([
      302, 403,
    ]);
    expect(readForm).not.toHaveBeenCalled();
  });

  it("presents the form with its sent moment, answers and files, reading any spelling of its ids", async () => {
    // arrange
    const { coachCheckInFormsController, readForm } = createController();

    // act
    const view = await coachCheckInFormsController.loadClientCheckInForm(
      createRequestArgs({ session: COACH_SESSION }),
      { clientId: CLIENT_ID.toUpperCase(), formId: FORM_ID.toUpperCase() },
    );

    // assert
    expect(view).toEqual({
      state: "form",
      sentAt: "2026-12-08T16:42:00.000Z",
      answers: ANSWERS,
      files: [PAGE_FILE],
    });
    expect(readForm).toHaveBeenCalledExactlyOnceWith({
      clientId: CLIENT_ID,
      formId: FORM_ID,
    });
  });

  it("answers not found for a form the use case does not find", async () => {
    // arrange
    const { coachCheckInFormsController, readForm } = createController();
    readForm.mockResolvedValue({ status: "not-found" });

    // act
    const view = await coachCheckInFormsController.loadClientCheckInForm(
      createRequestArgs({ session: COACH_SESSION }),
      { clientId: CLIENT_ID, formId: FORM_ID },
    );

    // assert
    expect(view).toEqual({ state: "not-found" });
  });

  it.each([
    { clientId: CLIENT_ID, formId: undefined },
    { clientId: CLIENT_ID, formId: "not-an-id" },
    { clientId: "client-1", formId: FORM_ID },
  ])(
    "answers not found for an id that is no identifier without reading anything (%o)",
    async (form) => {
      // arrange
      const { coachCheckInFormsController, readForm } = createController();

      // act
      const view = await coachCheckInFormsController.loadClientCheckInForm(
        createRequestArgs({ session: COACH_SESSION }),
        form,
      );

      // assert
      expect(view).toEqual({ state: "not-found" });
      expect(readForm).not.toHaveBeenCalled();
    },
  );
});
