import { describe, expect, it, vi } from "vitest";

import type {
  ListOwnSentCheckInFormsUseCase,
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

function createController(moments: SentFormMoment[] = []) {
  const execute = vi
    .fn<ListOwnSentCheckInFormsUseCase["execute"]>()
    .mockResolvedValue(moments);

  return {
    execute,
    ownSentCheckInFormsController: new OwnSentCheckInFormsController({
      listOwnSentCheckInFormsUseCase: {
        execute,
      } as unknown as ListOwnSentCheckInFormsUseCase,
    }),
  };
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
    const { ownSentCheckInFormsController, execute } = createController([
      {
        id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
        sentAt: new Date("2026-12-19T16:42:00.000Z"),
      },
    ]);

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
