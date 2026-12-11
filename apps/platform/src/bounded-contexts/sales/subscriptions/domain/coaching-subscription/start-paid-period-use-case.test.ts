import { describe, expect, it, vi } from "vitest";

import type { CoachingPeriodHandlerPort } from "./coaching-period-handler-port";
import {
  CoachingSubscription,
  type CoachingSubscriptionSnapshot,
} from "./coaching-subscription";
import type { CoachingSubscriptionIncidentsPort } from "./coaching-subscription-incidents-port";
import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";
import { StartPaidPeriodUseCase } from "./start-paid-period-use-case";

const CLIENT_ID = "client-1";
const PAID_AT = new Date("2026-10-02T10:00:00.000Z");
const PURCHASE_PAID_THROUGH = new Date("2027-01-02T10:00:00.000Z");
const DAY_ONE = new Date("2026-11-04T08:30:00.000Z");
const DELIVERED_PAID_THROUGH = new Date("2027-02-04T08:30:00.000Z");

function subscriptionOf(
  overrides: Partial<CoachingSubscriptionSnapshot> = {},
): CoachingSubscription {
  return CoachingSubscription.reconstitute({
    id: "subscription-1",
    clientId: CLIENT_ID,
    bundleId: "3-months",
    months: 3,
    tier: "regular",
    amountCents: 44700,
    currency: "eur",
    paymentCustomerId: "cus_1",
    paymentSubscriptionId: "sub_1",
    checkoutSessionId: "cs_1",
    paidAt: PAID_AT,
    paidThrough: PURCHASE_PAID_THROUGH,
    startChoice: "waiting",
    programStartsAt: new Date("2026-10-16T10:00:00.000Z"),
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

function createSubscriptions(...found: (CoachingSubscription | null)[]) {
  const findCurrentForClient = vi.fn();

  for (const subscription of found) {
    findCurrentForClient.mockResolvedValueOnce(subscription);
  }

  return {
    findCurrentForClient,
    save: vi.fn().mockResolvedValue("saved"),
  } satisfies Pick<CoachingSubscriptionsPort, "findCurrentForClient" | "save">;
}

function createIncidents() {
  return {
    subscriptionCancelled: vi.fn(),
    subscriptionCancellationFailed: vi.fn(),
    programStartedNow: vi.fn(),
    paidPeriodStarted: vi.fn(),
    renewalStarted: vi.fn(),
    renewalStartFailed: vi.fn(),
    renewalConfirmationNotRecorded: vi.fn(),
    subscriptionEventReconciled: vi.fn(),
    refundSettled: vi.fn(),
    paymentMethodSessionOpened: vi.fn(),
    renewalHoldApplied: vi.fn(),
    renewalHoldFailed: vi.fn(),
    refundNotificationFailed: vi.fn(),
    paymentEventRejected: vi.fn(),
    paymentCardEventMirrored: vi.fn(),
    paymentCardRefreshFailed: vi.fn(),
    coachingEndNotPropagated: vi.fn(),
    coachingPeriodNotPropagated: vi.fn(),
  } satisfies CoachingSubscriptionIncidentsPort;
}

function createCoachingPeriod() {
  return {
    paidThroughExtended: vi.fn().mockResolvedValue(undefined),
    programStarted: vi.fn().mockResolvedValue(undefined),
  } satisfies CoachingPeriodHandlerPort;
}

function startPaidPeriodUseCaseOver(collaborators: {
  subscriptions: ReturnType<typeof createSubscriptions>;
  incidents?: ReturnType<typeof createIncidents>;
  coachingPeriod?: ReturnType<typeof createCoachingPeriod>;
}) {
  return new StartPaidPeriodUseCase({
    coachingPeriods: [collaborators.coachingPeriod ?? createCoachingPeriod()],
    coachingSubscriptionIncidentsPort:
      collaborators.incidents ?? createIncidents(),
    coachingSubscriptionsPort: collaborators.subscriptions,
  });
}

describe("StartPaidPeriodUseCase", () => {
  it("starts the paid period of her current subscription and tells her check-in series", async () => {
    // arrange
    const waiting = subscriptionOf();
    const subscriptions = createSubscriptions(waiting);
    const incidents = createIncidents();
    const coachingPeriod = createCoachingPeriod();
    const startPaidPeriodUseCase = startPaidPeriodUseCaseOver({
      subscriptions,
      incidents,
      coachingPeriod,
    });

    // act
    await startPaidPeriodUseCase.execute({
      clientId: CLIENT_ID,
      dayOne: DAY_ONE,
    });

    // assert
    expect(subscriptions.findCurrentForClient).toHaveBeenCalledWith(CLIENT_ID);
    expect(subscriptions.save).toHaveBeenCalledTimes(1);
    expect(subscriptions.save).toHaveBeenCalledWith({
      subscription: waiting.programDelivered(DAY_ONE),
      previous: waiting,
    });
    expect(incidents.paidPeriodStarted).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      dayOne: DAY_ONE,
      paidThrough: DELIVERED_PAID_THROUGH,
    });
    expect(coachingPeriod.paidThroughExtended).toHaveBeenCalledTimes(1);
    expect(coachingPeriod.paidThroughExtended).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      paidThrough: DELIVERED_PAID_THROUGH,
    });
    expect(coachingPeriod.programStarted).not.toHaveBeenCalled();
  });

  it("saves nothing and tells nobody when day 1 is already recorded", async () => {
    // arrange
    const subscriptions = createSubscriptions(
      subscriptionOf({
        status: "active",
        dayOne: new Date("2026-10-20T09:00:00.000Z"),
        paidThrough: new Date("2027-01-20T09:00:00.000Z"),
      }),
    );
    const incidents = createIncidents();
    const coachingPeriod = createCoachingPeriod();
    const startPaidPeriodUseCase = startPaidPeriodUseCaseOver({
      subscriptions,
      incidents,
      coachingPeriod,
    });

    // act
    await startPaidPeriodUseCase.execute({
      clientId: CLIENT_ID,
      dayOne: DAY_ONE,
    });

    // assert
    expect(subscriptions.save).not.toHaveBeenCalled();
    expect(incidents.paidPeriodStarted).not.toHaveBeenCalled();
    expect(coachingPeriod.paidThroughExtended).not.toHaveBeenCalled();
  });

  it("records day 1 for a cancelled subscription without telling her check-in series", async () => {
    // arrange
    const cancelled = subscriptionOf({
      status: "cancelled",
      cancelledAt: new Date("2026-10-10T10:00:00.000Z"),
      accessEndsAt: PURCHASE_PAID_THROUGH,
    });
    const subscriptions = createSubscriptions(cancelled);
    const incidents = createIncidents();
    const coachingPeriod = createCoachingPeriod();
    const startPaidPeriodUseCase = startPaidPeriodUseCaseOver({
      subscriptions,
      incidents,
      coachingPeriod,
    });

    // act
    await startPaidPeriodUseCase.execute({
      clientId: CLIENT_ID,
      dayOne: DAY_ONE,
    });

    // assert
    expect(subscriptions.save).toHaveBeenCalledWith({
      subscription: cancelled.programDelivered(DAY_ONE),
      previous: cancelled,
    });
    expect(incidents.paidPeriodStarted).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      dayOne: DAY_ONE,
      paidThrough: PURCHASE_PAID_THROUGH,
    });
    expect(coachingPeriod.paidThroughExtended).not.toHaveBeenCalled();
  });

  it("does nothing for a client with no subscription", async () => {
    // arrange
    const subscriptions = createSubscriptions(null);
    const incidents = createIncidents();
    const coachingPeriod = createCoachingPeriod();
    const startPaidPeriodUseCase = startPaidPeriodUseCaseOver({
      subscriptions,
      incidents,
      coachingPeriod,
    });

    // act
    await startPaidPeriodUseCase.execute({
      clientId: CLIENT_ID,
      dayOne: DAY_ONE,
    });

    // assert
    expect(subscriptions.save).not.toHaveBeenCalled();
    expect(incidents.paidPeriodStarted).not.toHaveBeenCalled();
    expect(coachingPeriod.paidThroughExtended).not.toHaveBeenCalled();
  });

  it("retries once from a fresh read when the save is stale", async () => {
    // arrange
    const first = subscriptionOf();
    const fresh = subscriptionOf({
      paymentProblemSince: new Date("2026-10-30T10:00:00.000Z"),
    });
    const subscriptions = createSubscriptions(first, fresh);
    subscriptions.save.mockResolvedValueOnce("stale");
    const incidents = createIncidents();
    const coachingPeriod = createCoachingPeriod();
    const startPaidPeriodUseCase = startPaidPeriodUseCaseOver({
      subscriptions,
      incidents,
      coachingPeriod,
    });

    // act
    await startPaidPeriodUseCase.execute({
      clientId: CLIENT_ID,
      dayOne: DAY_ONE,
    });

    // assert
    expect(subscriptions.save).toHaveBeenCalledTimes(2);
    expect(subscriptions.save).toHaveBeenLastCalledWith({
      subscription: fresh.programDelivered(DAY_ONE),
      previous: fresh,
    });
    expect(incidents.paidPeriodStarted).toHaveBeenCalledTimes(1);
    expect(coachingPeriod.paidThroughExtended).toHaveBeenCalledTimes(1);
  });

  it("throws when the subscription keeps changing", async () => {
    // arrange
    const subscriptions = createSubscriptions(
      subscriptionOf(),
      subscriptionOf(),
    );
    subscriptions.save.mockResolvedValue("stale");
    const incidents = createIncidents();
    const coachingPeriod = createCoachingPeriod();
    const startPaidPeriodUseCase = startPaidPeriodUseCaseOver({
      subscriptions,
      incidents,
      coachingPeriod,
    });

    // act
    const starting = startPaidPeriodUseCase.execute({
      clientId: CLIENT_ID,
      dayOne: DAY_ONE,
    });

    // assert
    await expect(starting).rejects.toThrow(
      "Coaching subscription subscription-1 kept changing while her paid period was starting.",
    );
    expect(subscriptions.save).toHaveBeenCalledTimes(2);
    expect(incidents.paidPeriodStarted).not.toHaveBeenCalled();
    expect(coachingPeriod.paidThroughExtended).not.toHaveBeenCalled();
  });

  it("keeps the paid period when her check-in series cannot be told", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    const incidents = createIncidents();
    const coachingPeriod = createCoachingPeriod();
    const failure = new TypeError("connection reset");
    coachingPeriod.paidThroughExtended.mockRejectedValue(failure);
    const startPaidPeriodUseCase = startPaidPeriodUseCaseOver({
      subscriptions,
      incidents,
      coachingPeriod,
    });

    // act
    const starting = startPaidPeriodUseCase.execute({
      clientId: CLIENT_ID,
      dayOne: DAY_ONE,
    });

    // assert
    await expect(starting).resolves.toBeUndefined();
    expect(subscriptions.save).toHaveBeenCalledTimes(1);
    expect(incidents.paidPeriodStarted).toHaveBeenCalledTimes(1);
    expect(incidents.coachingPeriodNotPropagated).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      clientId: CLIENT_ID,
      error: failure,
    });
  });
});
