import { describe, expect, it, vi } from "vitest";

import {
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

import { loader } from "./program";

describe("client program loader", () => {
  it("loads her own program from her training programs and her status from her subscription", async () => {
    // arrange
    const { args, ownProgram, subscription, program, programStatus } =
      routeArguments();

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded).toEqual({ program, programStatus });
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
    expect(loaded).toEqual({ program, programStatus: null });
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
  const args = createRequestArgs({
    contexts: [
      contextEntry(trainingProgramsContext, {
        ownProgramController: ownProgram,
      } as unknown as TrainingProgramsFeature),
      contextEntry(subscriptionsContext, {
        subscriptionController: subscription,
      } as unknown as SubscriptionsFeature),
    ],
    request: new Request("https://evoa.fit/client/program"),
  });

  return { args, ownProgram, subscription, program, programStatus };
}
