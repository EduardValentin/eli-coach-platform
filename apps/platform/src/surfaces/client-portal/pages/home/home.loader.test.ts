import { describe, expect, it, vi } from "vitest";

import {
  clientOnboardingContext,
  type ClientOnboardingFeature,
  clientProfileContext,
  type ClientProfileFeature,
} from "~/bounded-contexts/clients/public/request-context";
import {
  checkInFormsContext,
  type CheckInFormsFeature,
  trainingProgramsContext,
  type TrainingProgramsFeature,
} from "~/bounded-contexts/programs/public/request-context";
import {
  subscriptionsContext,
  type SubscriptionsFeature,
} from "~/bounded-contexts/sales/public/request-context";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";

import { loader } from "./home";

describe("client dashboard loader", () => {
  it("loads her program status from her subscription, her open details request from her onboarding, what measurements are due from her profile and her check-in form", async () => {
    // arrange
    const {
      args,
      subscription,
      clientMeasurements,
      controller,
      programStatus,
      ownProgram,
      ownCheckInForm,
    } = routeArguments();
    clientMeasurements.loadNudge.mockResolvedValue({ dueLine: "weigh-in" });
    controller.loadOpenRequest.mockResolvedValue({
      note: "Which day suits you best now?",
    });

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded).toEqual({
      checkInForm: { state: "no-form" },
      detailsRequest: { note: "Which day suits you best now?" },
      dueLine: "weigh-in",
      programState: "awaiting",
      programStatus,
    });
    expect(ownProgram.loadOwnProgramState).toHaveBeenCalledWith(args);
    expect(ownCheckInForm.loadOwnCheckInForm).toHaveBeenCalledWith(args);
    expect(subscription.loadProgramStatus).toHaveBeenCalledWith(args);
    expect(controller.loadOpenRequest).toHaveBeenCalledWith(args);
    expect(clientMeasurements.loadNudge).toHaveBeenCalledWith(args);
  });

  it("hands her no card when she has no program status yet", async () => {
    // arrange
    const { args, subscription } = routeArguments();
    subscription.loadProgramStatus.mockResolvedValue(null);

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded).toEqual({
      checkInForm: { state: "no-form" },
      detailsRequest: null,
      dueLine: null,
      programState: "awaiting",
      programStatus: null,
    });
  });
});

function routeArguments() {
  const programStatus = {
    kind: "submitted" as const,
    submittedAt: "2026-10-01T09:00:00.000Z",
    workStartsOn: null,
  };
  const subscription = {
    loadProgramStatus: vi.fn().mockResolvedValue(programStatus),
  };
  const ownProgram = {
    loadOwnProgramState: vi.fn().mockResolvedValue("awaiting"),
  };
  const ownCheckInForm = {
    loadOwnCheckInForm: vi.fn().mockResolvedValue({ state: "no-form" }),
  };
  const controller = {
    loadOpenRequest: vi.fn().mockResolvedValue(null),
  };
  const clientMeasurements = {
    loadNudge: vi.fn().mockResolvedValue({ dueLine: null }),
  };
  const args = createRequestArgs({
    contexts: [
      contextEntry(trainingProgramsContext, {
        ownProgramController: ownProgram,
      } as unknown as TrainingProgramsFeature),
      contextEntry(checkInFormsContext, {
        ownCheckInFormController: ownCheckInForm,
      } as unknown as CheckInFormsFeature),
      contextEntry(subscriptionsContext, {
        subscriptionController: subscription,
      } as unknown as SubscriptionsFeature),
      contextEntry(clientOnboardingContext, {
        clientOnboardingController: controller,
      } as unknown as ClientOnboardingFeature),
      contextEntry(clientProfileContext, {
        clientMeasurementsController: clientMeasurements,
      } as unknown as ClientProfileFeature),
    ],
    request: new Request("https://evoa.fit/client"),
  });

  return {
    args,
    subscription,
    clientMeasurements,
    controller,
    ownProgram,
    ownCheckInForm,
    programStatus,
  };
}
