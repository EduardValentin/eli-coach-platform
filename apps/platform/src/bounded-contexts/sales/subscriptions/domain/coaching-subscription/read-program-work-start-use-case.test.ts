import { describe, expect, it } from "vitest";

import {
  CoachingSubscription,
  type CoachingSubscriptionSnapshot,
} from "./coaching-subscription";
import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";
import { ReadProgramWorkStartUseCase } from "./read-program-work-start-use-case";

const PAID_AT = new Date("2026-10-21T08:00:00.000Z");
const WITHDRAWAL_ENDS = new Date("2026-11-04T08:00:00.000Z");

function subscriptionOf(
  overrides: Partial<CoachingSubscriptionSnapshot> = {},
): CoachingSubscription {
  return CoachingSubscription.reconstitute({
    id: "subscription-1",
    clientId: "client-1",
    bundleId: "3-months",
    months: 3,
    tier: "regular",
    amountCents: 44700,
    currency: "eur",
    paymentCustomerId: "cus_1",
    paymentSubscriptionId: "sub_1",
    checkoutSessionId: "cs_1",
    paidAt: PAID_AT,
    paidThrough: new Date("2027-01-21T08:00:00.000Z"),
    startChoice: "immediate",
    programStartsAt: PAID_AT,
    status: "not-started",
    cancelledAt: null,
    accessEndsAt: null,
    paymentProblemSince: null,
    refund: null,
    dayOne: null,
    renewalConfirmedAt: null,
    ...overrides,
  });
}

function readProgramWorkStartUseCaseOver(
  subscription: CoachingSubscription | null,
) {
  const coachingSubscriptionsPort: Pick<
    CoachingSubscriptionsPort,
    "findCurrentForClient"
  > = {
    findCurrentForClient: async (clientId) =>
      subscription?.clientId === clientId ? subscription : null,
  };

  return new ReadProgramWorkStartUseCase({ coachingSubscriptionsPort });
}

describe("ReadProgramWorkStartUseCase", () => {
  it("answers the instant program work may start for a client who waits out the withdrawal period", async () => {
    // arrange
    const readProgramWorkStartUseCase = readProgramWorkStartUseCaseOver(
      subscriptionOf({
        startChoice: "waiting",
        programStartsAt: WITHDRAWAL_ENDS,
      }),
    );

    // act
    const workStart = await readProgramWorkStartUseCase.execute("client-1");

    // assert
    expect(workStart).toEqual(WITHDRAWAL_ENDS);
  });

  it("answers nothing for a client who chose to start immediately or asked to start now", async () => {
    // arrange
    const readProgramWorkStartUseCase = readProgramWorkStartUseCaseOver(
      subscriptionOf({ startChoice: "immediate" }),
    );

    // act
    const workStart = await readProgramWorkStartUseCase.execute("client-1");

    // assert
    expect(workStart).toBeNull();
  });

  it("answers nothing for a client with no coaching subscription", async () => {
    // arrange
    const readProgramWorkStartUseCase = readProgramWorkStartUseCaseOver(null);

    // act
    const workStart = await readProgramWorkStartUseCase.execute("client-1");

    // assert
    expect(workStart).toBeNull();
  });
});
