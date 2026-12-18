import { describe, expect, it, vi } from "vitest";

import {
  trainingProgramsContext,
  type TrainingProgramsFeature,
} from "~/bounded-contexts/programs/public/request-context";
import {
  checkInFormsContext,
  type CheckInFormsFeature,
} from "~/bounded-contexts/programs/public/request-context";
import {
  subscriptionsContext,
  type SubscriptionsFeature,
} from "~/bounded-contexts/sales/public/request-context";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";

import { loader } from "./program";

describe("client program loader", () => {
  it("loads her own program from her training programs and her status from her subscription", async () => {
    // arrange
    const { args, ownProgram, subscription, program, programStatus } =
      routeArguments();

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded).toEqual({
      program,
      programStatus,
      checkInForm: { state: "no-form" },
    });
    expect(ownProgram.loadOwnProgram).toHaveBeenCalledWith(args);
    expect(subscription.loadProgramStatus).toHaveBeenCalledWith(args);
  });

  it("loads her program without a status when she has none", async () => {
    // arrange
    const { args, subscription, program } = routeArguments();
    subscription.loadProgramStatus.mockResolvedValue(null);

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded).toEqual({
      program,
      programStatus: null,
      checkInForm: { state: "no-form" },
    });
  });

  it("reads her check-in form's facts only when her program is published", async () => {
    // arrange
    const { args, ownProgram, checkInForm, formView } = routeArguments();
    ownProgram.loadOwnProgram.mockResolvedValue({ state: "published" });

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded).toMatchObject({ checkInForm: formView });
    expect(checkInForm.loadOwnCheckInForm).toHaveBeenCalledWith(args);
  });

  it("does not read her check-in form while her program is not published", async () => {
    // arrange
    const { args, checkInForm } = routeArguments();

    // act
    await loader(args);

    // assert
    expect(checkInForm.loadOwnCheckInForm).not.toHaveBeenCalled();
  });
});

function routeArguments() {
  const program = { state: "awaiting" as const };
  const programStatus = {
    kind: "submitted" as const,
    submittedAt: "2026-10-01T09:00:00.000Z",
    workStartsOn: null,
    startNowUntil: null,
  };
  const ownProgram = {
    loadOwnProgram: vi.fn().mockResolvedValue(program),
  };
  const subscription = {
    loadProgramStatus: vi.fn().mockResolvedValue(programStatus),
  };
  const formView = {
    state: "form" as const,
    now: "2026-12-08T12:00:00.000Z",
    dayOne: "2026-12-04T12:00:00.000Z",
    nextWeeklyCall: null,
    sentForms: [],
  };
  const checkInForm = {
    loadOwnCheckInForm: vi.fn().mockResolvedValue(formView),
  };
  const args = createRequestArgs({
    contexts: [
      contextEntry(trainingProgramsContext, {
        ownProgramController: ownProgram,
      } as unknown as TrainingProgramsFeature),
      contextEntry(checkInFormsContext, {
        ownCheckInFormController: checkInForm,
      } as unknown as CheckInFormsFeature),
      contextEntry(subscriptionsContext, {
        subscriptionController: subscription,
      } as unknown as SubscriptionsFeature),
    ],
    request: new Request("https://evoa.fit/client/program"),
  });

  return {
    args,
    ownProgram,
    subscription,
    checkInForm,
    formView,
    program,
    programStatus,
  };
}
