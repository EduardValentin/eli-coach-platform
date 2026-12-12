import { describe, expect, it, vi } from "vitest";

import {
  CoachingSubscription,
  type CoachingSubscriptionSnapshot,
} from "./coaching-subscription";
import type { CoachingSubscriptionIncidentsPort } from "./coaching-subscription-incidents-port";
import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";
import type { PaymentSubscriptionsPort } from "./payment-subscriptions-port";
import { SettleRenewalUseCase } from "./settle-renewal-use-case";

const CLIENT_ID = "client-1";
const DAY_ONE = new Date("2026-11-04T08:30:00.000Z");
const PAID_THROUGH = new Date("2027-02-04T08:30:00.000Z");
const NOW = new Date("2026-11-04T08:30:02.000Z");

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
    paidAt: new Date("2026-10-02T10:00:00.000Z"),
    paidThrough: PAID_THROUGH,
    startChoice: "waiting",
    programStartsAt: new Date("2026-10-16T10:00:00.000Z"),
    status: "active",
    cancelledAt: null,
    accessEndsAt: null,
    paymentProblemSince: null,
    refund: null,
    dayOne: DAY_ONE,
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

function createPaymentSubscriptions() {
  return {
    startRenewals: vi.fn().mockResolvedValue(undefined),
  } satisfies Pick<PaymentSubscriptionsPort, "startRenewals">;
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

function settleRenewalUseCaseOver(collaborators: {
  subscriptions: ReturnType<typeof createSubscriptions>;
  paymentSubscriptions?: ReturnType<typeof createPaymentSubscriptions>;
  incidents?: ReturnType<typeof createIncidents>;
}) {
  return new SettleRenewalUseCase({
    clockPort: { now: () => NOW },
    coachingSubscriptionsPort: collaborators.subscriptions,
    coachingSubscriptionIncidentsPort:
      collaborators.incidents ?? createIncidents(),
    paymentSubscriptionsPort:
      collaborators.paymentSubscriptions ?? createPaymentSubscriptions(),
  });
}

describe("SettleRenewalUseCase", () => {
  it("starts renewals on her stored paid-through and records the confirmation", async () => {
    // arrange
    const awaiting = subscriptionOf();
    const subscriptions = createSubscriptions(awaiting);
    const paymentSubscriptions = createPaymentSubscriptions();
    const incidents = createIncidents();
    const settleRenewalUseCase = settleRenewalUseCaseOver({
      subscriptions,
      paymentSubscriptions,
      incidents,
    });

    // act
    await settleRenewalUseCase.execute(CLIENT_ID);

    // assert
    expect(subscriptions.findCurrentForClient).toHaveBeenCalledWith(CLIENT_ID);
    expect(paymentSubscriptions.startRenewals).toHaveBeenCalledTimes(1);
    expect(paymentSubscriptions.startRenewals).toHaveBeenCalledWith({
      paymentSubscriptionId: "sub_1",
      firstRenewalAt: PAID_THROUGH,
    });
    expect(subscriptions.save).toHaveBeenCalledTimes(1);
    expect(subscriptions.save).toHaveBeenCalledWith({
      subscription: awaiting.renewalConfirmed(NOW),
      previous: awaiting,
    });
    expect(
      subscriptions.save.mock.calls[0]?.[0].subscription.renewalConfirmedAt,
    ).toEqual(NOW);
    expect(incidents.renewalStarted).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      paymentSubscriptionId: "sub_1",
      firstRenewalAt: PAID_THROUGH,
    });
  });

  it.each(["not-started", "cancelled", "ended"] as const)(
    "tells the provider nothing while she is %s",
    async (status) => {
      // arrange
      const subscriptions = createSubscriptions(subscriptionOf({ status }));
      const paymentSubscriptions = createPaymentSubscriptions();
      const incidents = createIncidents();
      const settleRenewalUseCase = settleRenewalUseCaseOver({
        subscriptions,
        paymentSubscriptions,
        incidents,
      });

      // act
      await settleRenewalUseCase.execute(CLIENT_ID);

      // assert
      expect(paymentSubscriptions.startRenewals).not.toHaveBeenCalled();
      expect(subscriptions.save).not.toHaveBeenCalled();
      expect(incidents.renewalStarted).not.toHaveBeenCalled();
    },
  );

  it("tells the provider nothing when the renewal is already confirmed", async () => {
    // arrange
    const subscriptions = createSubscriptions(
      subscriptionOf({
        renewalConfirmedAt: new Date("2026-11-04T08:30:01.000Z"),
      }),
    );
    const paymentSubscriptions = createPaymentSubscriptions();
    const settleRenewalUseCase = settleRenewalUseCaseOver({
      subscriptions,
      paymentSubscriptions,
    });

    // act
    await settleRenewalUseCase.execute(CLIENT_ID);

    // assert
    expect(paymentSubscriptions.startRenewals).not.toHaveBeenCalled();
    expect(subscriptions.save).not.toHaveBeenCalled();
  });

  it("reports a provider failure and leaves her not confirmed", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    const paymentSubscriptions = createPaymentSubscriptions();
    const failure = new TypeError("stripe unreachable");
    paymentSubscriptions.startRenewals.mockRejectedValue(failure);
    const incidents = createIncidents();
    const settleRenewalUseCase = settleRenewalUseCaseOver({
      subscriptions,
      paymentSubscriptions,
      incidents,
    });

    // act
    const settling = settleRenewalUseCase.execute(CLIENT_ID);

    // assert
    await expect(settling).resolves.toBeUndefined();
    expect(incidents.renewalStartFailed).toHaveBeenCalledTimes(1);
    expect(incidents.renewalStartFailed).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      paymentSubscriptionId: "sub_1",
      firstRenewalAt: PAID_THROUGH,
      error: failure,
    });
    expect(incidents.renewalStarted).not.toHaveBeenCalled();
    expect(subscriptions.save).not.toHaveBeenCalled();
  });

  it("records the confirmation on a fresh read when the save is stale and she still awaits it", async () => {
    // arrange
    const first = subscriptionOf();
    const fresh = subscriptionOf({
      paymentProblemSince: new Date("2026-11-04T08:30:01.000Z"),
    });
    const subscriptions = createSubscriptions(first, fresh);
    subscriptions.save.mockResolvedValueOnce("stale");
    const paymentSubscriptions = createPaymentSubscriptions();
    const incidents = createIncidents();
    const settleRenewalUseCase = settleRenewalUseCaseOver({
      subscriptions,
      paymentSubscriptions,
      incidents,
    });

    // act
    await settleRenewalUseCase.execute(CLIENT_ID);

    // assert
    expect(paymentSubscriptions.startRenewals).toHaveBeenCalledTimes(1);
    expect(subscriptions.save).toHaveBeenCalledTimes(2);
    expect(subscriptions.save).toHaveBeenLastCalledWith({
      subscription: fresh.renewalConfirmed(NOW),
      previous: fresh,
    });
    expect(incidents.renewalConfirmationNotRecorded).not.toHaveBeenCalled();
  });

  it("records nothing when the fresh read no longer awaits it", async () => {
    // arrange
    const fresh = subscriptionOf({
      status: "cancelled",
      cancelledAt: new Date("2026-11-04T08:30:01.000Z"),
      accessEndsAt: PAID_THROUGH,
    });
    const subscriptions = createSubscriptions(subscriptionOf(), fresh);
    subscriptions.save.mockResolvedValueOnce("stale");
    const incidents = createIncidents();
    const settleRenewalUseCase = settleRenewalUseCaseOver({
      subscriptions,
      incidents,
    });

    // act
    await settleRenewalUseCase.execute(CLIENT_ID);

    // assert
    expect(subscriptions.save).toHaveBeenCalledTimes(1);
    expect(incidents.renewalConfirmationNotRecorded).not.toHaveBeenCalled();
  });

  it("records nothing and reports when the subscription keeps changing", async () => {
    // arrange
    const subscriptions = createSubscriptions(
      subscriptionOf(),
      subscriptionOf(),
    );
    subscriptions.save.mockResolvedValue("stale");
    const paymentSubscriptions = createPaymentSubscriptions();
    const incidents = createIncidents();
    const settleRenewalUseCase = settleRenewalUseCaseOver({
      subscriptions,
      paymentSubscriptions,
      incidents,
    });

    // act
    const settling = settleRenewalUseCase.execute(CLIENT_ID);

    // assert
    await expect(settling).resolves.toBeUndefined();
    expect(incidents.renewalConfirmationNotRecorded).toHaveBeenCalledTimes(1);
    expect(incidents.renewalConfirmationNotRecorded).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      paymentSubscriptionId: "sub_1",
      firstRenewalAt: PAID_THROUGH,
    });
    expect(paymentSubscriptions.startRenewals).toHaveBeenCalledTimes(1);
    expect(subscriptions.save).toHaveBeenCalledTimes(2);
  });

  it("does nothing for a client with no subscription", async () => {
    // arrange
    const subscriptions = createSubscriptions(null);
    const paymentSubscriptions = createPaymentSubscriptions();
    const incidents = createIncidents();
    const settleRenewalUseCase = settleRenewalUseCaseOver({
      subscriptions,
      paymentSubscriptions,
      incidents,
    });

    // act
    await settleRenewalUseCase.execute(CLIENT_ID);

    // assert
    expect(paymentSubscriptions.startRenewals).not.toHaveBeenCalled();
    expect(subscriptions.save).not.toHaveBeenCalled();
    expect(incidents.renewalStarted).not.toHaveBeenCalled();
  });
});
