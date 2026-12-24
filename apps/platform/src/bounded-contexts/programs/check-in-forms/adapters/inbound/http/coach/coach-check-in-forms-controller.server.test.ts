import { describe, expect, it, vi } from "vitest";

import type { ResolvedSession } from "~/bounded-contexts/access/public/session";
import {
  CalendarDay,
  type FormExpectation,
  type ReadClientCheckInFormsUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { CoachCheckInFormsController } from "./coach-check-in-forms-controller.server";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const FORM_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const COACH_SESSION: ResolvedSession = {
  account: { authSubjectId: "user_eli", id: "acct_eli", role: "COACH" },
  kind: "authenticated",
};
const CLIENT_SESSION: ResolvedSession = {
  account: { authSubjectId: "user_ana", id: "acct_ana", role: "CLIENT" },
  kind: "authenticated",
};
const ANONYMOUS_SESSION: ResolvedSession = { kind: "anonymous" };

type FormsReading = Awaited<
  ReturnType<ReadClientCheckInFormsUseCase["execute"]>
>;

function readingWith(expectation: FormExpectation): FormsReading {
  return {
    status: "forms",
    forms: [{ id: FORM_ID, sentAt: new Date("2026-12-08T16:42:00.000Z") }],
    expectation,
  };
}

function createController(
  reading: FormsReading = readingWith({ status: "nothing-due" }),
) {
  const readForms = vi
    .fn<ReadClientCheckInFormsUseCase["execute"]>()
    .mockResolvedValue(reading);

  return {
    readForms,
    coachCheckInFormsController: new CoachCheckInFormsController({
      readClientCheckInFormsUseCase: {
        execute: readForms,
      } as unknown as ReadClientCheckInFormsUseCase,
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
    "presents her forms by id and sent moment, with $presented",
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
        forms: [{ id: FORM_ID, sentAt: "2026-12-08T16:42:00.000Z" }],
        expectation: presented,
      });
      expect(readForms).toHaveBeenCalledExactlyOnceWith({
        clientId: CLIENT_ID,
      });
    },
  );
});
