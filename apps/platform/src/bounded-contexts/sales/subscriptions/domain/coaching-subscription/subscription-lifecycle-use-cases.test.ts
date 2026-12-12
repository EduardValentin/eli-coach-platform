import { describe, expect, it, vi } from "vitest";

import { CancelSubscriptionUseCase } from "./cancel-subscription-use-case";
import type { ClientLookupPort, SubscribedClient } from "./client-lookup-port";
import type { CoachingEndHandlerPort } from "./coaching-end-handler-port";
import type { CoachingPeriodHandlerPort } from "./coaching-period-handler-port";
import {
  CoachingSubscription,
  type CoachingSubscriptionSnapshot,
} from "./coaching-subscription";
import type { CoachingSubscriptionIncidentsPort } from "./coaching-subscription-incidents-port";
import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";
import { OpenPaymentMethodSessionUseCase } from "./open-payment-method-session-use-case";
import { PaymentCard } from "./payment-card";
import type { PaymentCardsPort } from "./payment-cards-port";
import type { PaymentSubscriptionsPort } from "./payment-subscriptions-port";
import { ReadClientSubscriptionUseCase } from "./read-client-subscription-use-case";
import { ReconcileSubscriptionEventUseCase } from "./reconcile-subscription-event-use-case";
import { RefundDue } from "./refund-due";
import type { RefundNotificationsPort } from "./refund-notifications-port";
import { SignedInSubscriptions } from "./signed-in-subscriptions";
import { StartProgramNowUseCase } from "./start-program-now-use-case";
import type { SubscriptionEvent } from "./subscription-event";

const CLIENT_ID = "client-1";
const AUTH_SUBJECT_ID = "user_ana";
const PAID_AT = new Date("2026-10-02T10:00:00.000Z");
const DAY_13 = new Date("2026-10-15T10:00:00.000Z");
const DAY_14 = new Date("2026-10-16T10:00:00.000Z");
const WITHDRAWAL_DEADLINE = new Date("2026-10-16T10:00:00.000Z");
const ACCESS_END = new Date("2027-01-02T10:00:00.000Z");
const RENEWED_THROUGH = new Date("2027-04-02T10:00:00.000Z");
const RETURN_URL = "https://evoa.example/client/settings";

function snapshotOf(
  overrides: Partial<CoachingSubscriptionSnapshot> = {},
): CoachingSubscriptionSnapshot {
  return {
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
    paidThrough: ACCESS_END,
    startChoice: "waiting",
    programStartsAt: WITHDRAWAL_DEADLINE,
    status: "not-started",
    cancelledAt: null,
    accessEndsAt: null,
    paymentProblemSince: null,
    refund: null,
    dayOne: null,
    renewalConfirmedAt: null,
    ...overrides,
  };
}

function subscriptionOf(
  overrides: Partial<CoachingSubscriptionSnapshot> = {},
): CoachingSubscription {
  return CoachingSubscription.reconstitute(snapshotOf(overrides));
}

function clockAt(now: Date) {
  return { now: () => now };
}

function createSubscriptions(found: CoachingSubscription | null) {
  return {
    findCurrentForClient: vi.fn().mockResolvedValue(found),
    findByPaymentSubscriptionId: vi.fn().mockResolvedValue(found),
    findCurrentByPaymentCustomerId: vi.fn().mockResolvedValue(found),
    findByPaymentIntentId: vi.fn().mockResolvedValue(found),
    save: vi.fn().mockResolvedValue("saved"),
    saveForEvent: vi.fn().mockResolvedValue("recorded"),
  } satisfies CoachingSubscriptionsPort;
}

function createCards(stored: PaymentCard | null) {
  return {
    findByPaymentCustomerId: vi.fn().mockResolvedValue(stored),
    save: vi.fn().mockResolvedValue("saved"),
    saveForEvent: vi.fn().mockResolvedValue("recorded"),
  } satisfies PaymentCardsPort;
}

function createPaymentSubscriptions() {
  return {
    holdRenewal: vi.fn().mockResolvedValue(undefined),
    startRenewals: vi.fn().mockResolvedValue(undefined),
    endNow: vi.fn().mockResolvedValue(undefined),
    endAt: vi.fn().mockResolvedValue(undefined),
    openPaymentMethodSession: vi
      .fn()
      .mockResolvedValue({ url: "https://billing.example/session" }),
  } satisfies PaymentSubscriptionsPort;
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

function createNotifications() {
  return {
    notifyRefundDue: vi.fn().mockResolvedValue("sent"),
  } satisfies RefundNotificationsPort;
}

const ana: SubscribedClient = {
  clientId: "client-1",
  firstName: "Ana",
  lastName: "Popescu",
  email: "ana@example.com",
};

function createClients(found: SubscribedClient | null = ana) {
  return {
    identityOf: vi.fn().mockResolvedValue(found),
  } satisfies Pick<ClientLookupPort, "identityOf">;
}

const anaReach = { clientId: CLIENT_ID };

function createClientReach(found: { clientId: string } | null = anaReach) {
  return {
    clientIdOf: vi.fn().mockResolvedValue(found?.clientId ?? null),
  } satisfies Pick<ClientLookupPort, "clientIdOf">;
}

function signedInOf(
  subscriptions: ReturnType<typeof createSubscriptions>,
  clientReach = createClientReach(),
) {
  return new SignedInSubscriptions({
    clientLookupPort: clientReach,
    coachingSubscriptionsPort: subscriptions,
  });
}

function createCoachingEnd() {
  return {
    coachingEnds: vi.fn().mockResolvedValue(undefined),
  } satisfies CoachingEndHandlerPort;
}

function createCoachingPeriod() {
  return {
    paidThroughExtended: vi.fn().mockResolvedValue(undefined),
    programStarted: vi.fn().mockResolvedValue(undefined),
  } satisfies CoachingPeriodHandlerPort;
}

function cancelUseCase(options: {
  now: Date;
  subscriptions: ReturnType<typeof createSubscriptions>;
  coachingEnd?: ReturnType<typeof createCoachingEnd>;
  paymentSubscriptions?: ReturnType<typeof createPaymentSubscriptions>;
  incidents?: ReturnType<typeof createIncidents>;
  notifications?: ReturnType<typeof createNotifications>;
  clients?: ReturnType<typeof createClients>;
  clientReach?: ReturnType<typeof createClientReach>;
}) {
  return new CancelSubscriptionUseCase({
    clientLookupPort: options.clients ?? createClients(),
    clockPort: clockAt(options.now),
    coachingEnds: [options.coachingEnd ?? createCoachingEnd()],
    coachingSubscriptionIncidentsPort: options.incidents ?? createIncidents(),
    refundNotificationsPort: options.notifications ?? createNotifications(),
    paymentSubscriptionsPort:
      options.paymentSubscriptions ?? createPaymentSubscriptions(),
    signedInSubscriptions: signedInOf(
      options.subscriptions,
      options.clientReach,
    ),
    coachingSubscriptionsPort: options.subscriptions,
  });
}

describe("CancelSubscriptionUseCase", () => {
  it("ends a waiting-path subscription in the provider now, records the full refund due and tells the coach", async () => {
    // arrange
    const current = subscriptionOf();
    const subscriptions = createSubscriptions(current);
    const paymentSubscriptions = createPaymentSubscriptions();
    const notifications = createNotifications();
    const incidents = createIncidents();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions,
      paymentSubscriptions,
      notifications,
      incidents,
    });
    const refund = RefundDue.full({
      amountCents: 44700,
      cancelledAt: DAY_13,
    }).toSnapshot();
    const cancelled = snapshotOf({
      status: "ended",
      cancelledAt: DAY_13,
      accessEndsAt: DAY_13,
      refund,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({
      status: "cancelled",
      rule: "full-refund",
      subscription: cancelled,
      refundDue: true,
    });
    expect(subscriptions.findCurrentForClient).toHaveBeenCalledWith(CLIENT_ID);
    expect(paymentSubscriptions.endNow).toHaveBeenCalledWith("sub_1");
    expect(subscriptions.save).toHaveBeenCalledWith({
      subscription: CoachingSubscription.reconstitute(cancelled),
      previous: current,
    });
    expect(notifications.notifyRefundDue).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      client: {
        clientId: "client-1",
        firstName: "Ana",
        lastName: "Popescu",
        email: "ana@example.com",
      },
      paid: { amountCents: 44700, currency: "eur", at: PAID_AT },
      cancelledAt: DAY_13,
      refund,
    });
    expect(incidents.subscriptionCancelled).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      startChoice: "waiting",
      rule: "full-refund",
      refundDueCents: 44700,
    });
  });

  it("schedules the end in the provider at purchase plus the bundle months and owes nothing once the withdrawal right is gone", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    const paymentSubscriptions = createPaymentSubscriptions();
    const notifications = createNotifications();
    const incidents = createIncidents();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_14,
      subscriptions,
      paymentSubscriptions,
      notifications,
      incidents,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({
      status: "cancelled",
      rule: "no-refund",
      subscription: snapshotOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
      }),
      refundDue: false,
    });
    expect(paymentSubscriptions.endAt).toHaveBeenCalledWith({
      paymentSubscriptionId: "sub_1",
      at: ACCESS_END,
    });
    expect(paymentSubscriptions.endNow).not.toHaveBeenCalled();
    expect(notifications.notifyRefundDue).not.toHaveBeenCalled();
    expect(incidents.subscriptionCancelled).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      startChoice: "waiting",
      rule: "no-refund",
      refundDueCents: 0,
    });
  });

  it("schedules the end in the provider at purchase plus the bundle months and owes nothing on the immediate path within the 14 days", async () => {
    // arrange
    const subscriptions = createSubscriptions(
      subscriptionOf({ startChoice: "immediate" }),
    );
    const paymentSubscriptions = createPaymentSubscriptions();
    const notifications = createNotifications();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions,
      paymentSubscriptions,
      notifications,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({
      status: "cancelled",
      rule: "no-refund",
      subscription: snapshotOf({
        startChoice: "immediate",
        status: "cancelled",
        cancelledAt: DAY_13,
        accessEndsAt: ACCESS_END,
      }),
      refundDue: false,
    });
    expect(paymentSubscriptions.endAt).toHaveBeenCalledWith({
      paymentSubscriptionId: "sub_1",
      at: ACCESS_END,
    });
    expect(paymentSubscriptions.endNow).not.toHaveBeenCalled();
    expect(notifications.notifyRefundDue).not.toHaveBeenCalled();
  });

  it("leaves the subscription unchanged and asks her to try again when the provider fails", async () => {
    // arrange
    const failure = new Error("provider down");
    const subscriptions = createSubscriptions(subscriptionOf());
    const paymentSubscriptions = createPaymentSubscriptions();
    paymentSubscriptions.endNow.mockRejectedValue(failure);
    const incidents = createIncidents();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions,
      paymentSubscriptions,
      incidents,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "provider_unavailable" });
    expect(subscriptions.save).not.toHaveBeenCalled();
    expect(incidents.subscriptionCancellationFailed).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      rule: "full-refund",
      error: failure,
    });
  });

  it("has nothing to cancel once the subscription has ended", async () => {
    // arrange
    const subscriptions = createSubscriptions(
      subscriptionOf({
        status: "ended",
        cancelledAt: DAY_13,
        accessEndsAt: DAY_13,
      }),
    );
    const paymentSubscriptions = createPaymentSubscriptions();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_14,
      subscriptions,
      paymentSubscriptions,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "nothing_to_cancel" });
    expect(paymentSubscriptions.endNow).not.toHaveBeenCalled();
    expect(subscriptions.save).not.toHaveBeenCalled();
  });

  it("finds nothing to cancel for a subject with no subscription", async () => {
    // arrange
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(null),
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "not_found" });
  });

  it("re-reads and saves again once when a webhook changed the subscription meanwhile, without asking the provider twice", async () => {
    // arrange
    const flagged = subscriptionOf({ paymentProblemSince: DAY_13 });
    const subscriptions = createSubscriptions(subscriptionOf());
    subscriptions.findCurrentForClient
      .mockResolvedValueOnce(subscriptionOf())
      .mockResolvedValueOnce(flagged);
    subscriptions.save
      .mockResolvedValueOnce("stale")
      .mockResolvedValueOnce("saved");
    const paymentSubscriptions = createPaymentSubscriptions();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_14,
      subscriptions,
      paymentSubscriptions,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toMatchObject({
      status: "cancelled",
      subscription: { paymentProblemSince: DAY_13, status: "cancelled" },
    });
    expect(subscriptions.save).toHaveBeenLastCalledWith({
      subscription: CoachingSubscription.reconstitute(
        snapshotOf({
          paymentProblemSince: DAY_13,
          status: "cancelled",
          cancelledAt: DAY_14,
          accessEndsAt: ACCESS_END,
        }),
      ),
      previous: flagged,
    });
    expect(paymentSubscriptions.endAt).toHaveBeenCalledTimes(1);
  });

  it("records the refund it decided when Stripe's end of that same cancellation was reconciled first, telling the coach once", async () => {
    // arrange
    const current = subscriptionOf();
    const providerEndedAt = new Date(DAY_13.getTime() + 1000);
    const providerEnded = current.end(providerEndedAt);
    const subscriptions = createSubscriptions(current);
    subscriptions.findCurrentForClient
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce(providerEnded);
    subscriptions.save
      .mockResolvedValueOnce("stale")
      .mockResolvedValueOnce("saved");
    const paymentSubscriptions = createPaymentSubscriptions();
    const notifications = createNotifications();
    const incidents = createIncidents();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions,
      paymentSubscriptions,
      notifications,
      incidents,
    });
    const refund = RefundDue.full({
      amountCents: 44700,
      cancelledAt: DAY_13,
    }).toSnapshot();
    const recorded = snapshotOf({
      status: "ended",
      cancelledAt: DAY_13,
      accessEndsAt: providerEndedAt,
      refund,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({
      status: "cancelled",
      rule: "full-refund",
      subscription: recorded,
      refundDue: true,
    });
    expect(subscriptions.save).toHaveBeenLastCalledWith({
      subscription: CoachingSubscription.reconstitute(recorded),
      previous: providerEnded,
    });
    expect(paymentSubscriptions.endNow).toHaveBeenCalledTimes(1);
    expect(notifications.notifyRefundDue).toHaveBeenCalledTimes(1);
    expect(notifications.notifyRefundDue).toHaveBeenCalledWith(
      expect.objectContaining({ cancelledAt: DAY_13, refund }),
    );
    expect(incidents.subscriptionCancelled).toHaveBeenCalledTimes(1);
    expect(incidents.subscriptionCancelled).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      startChoice: "waiting",
      rule: "full-refund",
      refundDueCents: 44700,
    });
  });

  it("has nothing to cancel and records no refund when the provider ended the subscription before her attempt", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf().end(DAY_13));
    const paymentSubscriptions = createPaymentSubscriptions();
    const notifications = createNotifications();
    const incidents = createIncidents();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions,
      paymentSubscriptions,
      notifications,
      incidents,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "nothing_to_cancel" });
    expect(paymentSubscriptions.endNow).not.toHaveBeenCalled();
    expect(subscriptions.save).not.toHaveBeenCalled();
    expect(notifications.notifyRefundDue).not.toHaveBeenCalled();
    expect(incidents.subscriptionCancelled).not.toHaveBeenCalled();
  });

  it("sends no second email when the re-read finds her refund already recorded", async () => {
    // arrange
    const current = subscriptionOf();
    const decided = current.cancel(DAY_13);
    const alreadyRecorded =
      decided.outcome === "cancelled" ? decided.subscription : current;
    const subscriptions = createSubscriptions(current);
    subscriptions.findCurrentForClient
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce(alreadyRecorded);
    subscriptions.save.mockResolvedValueOnce("stale");
    const notifications = createNotifications();
    const incidents = createIncidents();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions,
      notifications,
      incidents,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "nothing_to_cancel" });
    expect(subscriptions.save).toHaveBeenCalledTimes(1);
    expect(notifications.notifyRefundDue).not.toHaveBeenCalled();
    expect(incidents.subscriptionCancelled).not.toHaveBeenCalled();
  });

  it("fails the request when the subscription is still changing on the second save", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    subscriptions.save.mockResolvedValue("stale");
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_14,
      subscriptions,
    });

    // act
    const cancelling = cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    await expect(cancelling).rejects.toThrow();
    expect(subscriptions.save).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      "the email is refused",
      () => createNotifications(),
      (notifications: ReturnType<typeof createNotifications>) =>
        notifications.notifyRefundDue.mockResolvedValue("failed"),
    ],
    [
      "the email throws",
      () => createNotifications(),
      (notifications: ReturnType<typeof createNotifications>) =>
        notifications.notifyRefundDue.mockRejectedValue(new Error("down")),
    ],
  ])(
    "keeps the cancellation and reports it when %s",
    async (_label, create, fail) => {
      // arrange
      const notifications = create();
      fail(notifications);
      const incidents = createIncidents();
      const cancelSubscriptionUseCase = cancelUseCase({
        now: DAY_13,
        subscriptions: createSubscriptions(subscriptionOf()),
        notifications,
        incidents,
      });

      // act
      const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

      // assert
      expect(result).toMatchObject({ status: "cancelled" });
      expect(incidents.refundNotificationFailed).toHaveBeenCalledWith({
        subscriptionId: "subscription-1",
      });
    },
  );

  it.each([
    { rule: "full-refund", now: DAY_13, endsAt: DAY_13 },
    { rule: "no-refund", now: DAY_14, endsAt: ACCESS_END },
  ])(
    "tells check-ins her coaching ends at $endsAt on the $rule rule",
    async ({ now, endsAt }) => {
      // arrange
      const coachingEnd = createCoachingEnd();
      const cancelSubscriptionUseCase = cancelUseCase({
        now,
        subscriptions: createSubscriptions(subscriptionOf()),
        coachingEnd,
      });

      // act
      await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

      // assert
      expect(coachingEnd.coachingEnds).toHaveBeenCalledWith({
        clientId: "client-1",
        endsAt,
      });
    },
  );

  it("tells every coaching-end handler, reporting the one that fails without skipping the next", async () => {
    // arrange
    const failure = new Error("first handler down");
    const failing = createCoachingEnd();
    failing.coachingEnds.mockRejectedValue(failure);
    const listening = createCoachingEnd();
    const incidents = createIncidents();
    const subscriptions = createSubscriptions(subscriptionOf());
    const cancelSubscriptionUseCase = new CancelSubscriptionUseCase({
      clientLookupPort: createClients(),
      clockPort: clockAt(DAY_14),
      coachingEnds: [failing, listening],
      coachingSubscriptionIncidentsPort: incidents,
      refundNotificationsPort: createNotifications(),
      paymentSubscriptionsPort: createPaymentSubscriptions(),
      signedInSubscriptions: signedInOf(subscriptions),
      coachingSubscriptionsPort: subscriptions,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toMatchObject({ status: "cancelled", rule: "no-refund" });
    expect(listening.coachingEnds).toHaveBeenCalledWith({
      clientId: "client-1",
      endsAt: ACCESS_END,
    });
    expect(incidents.coachingEndNotPropagated).toHaveBeenCalledTimes(1);
    expect(incidents.coachingEndNotPropagated).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      clientId: "client-1",
      endsAt: ACCESS_END,
      error: failure,
    });
  });

  it("keeps the cancellation and reports it when the coaching end cannot be propagated", async () => {
    // arrange
    const failure = new Error("check-ins down");
    const coachingEnd = createCoachingEnd();
    coachingEnd.coachingEnds.mockRejectedValue(failure);
    const incidents = createIncidents();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_14,
      subscriptions: createSubscriptions(subscriptionOf()),
      coachingEnd,
      incidents,
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toMatchObject({ status: "cancelled", rule: "no-refund" });
    expect(incidents.coachingEndNotPropagated).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      clientId: "client-1",
      endsAt: ACCESS_END,
      error: failure,
    });
  });

  it.each([
    [
      "the provider fails",
      () => {
        const paymentSubscriptions = createPaymentSubscriptions();
        paymentSubscriptions.endNow.mockRejectedValue(new Error("down"));
        return { subscription: subscriptionOf(), paymentSubscriptions };
      },
    ],
    [
      "there is nothing to cancel",
      () => ({
        subscription: subscriptionOf({
          status: "ended",
          cancelledAt: DAY_13,
          accessEndsAt: DAY_13,
        }),
        paymentSubscriptions: createPaymentSubscriptions(),
      }),
    ],
  ])("tells check-ins nothing when %s", async (_situation, arrange) => {
    // arrange
    const { subscription, paymentSubscriptions } = arrange();
    const coachingEnd = createCoachingEnd();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(subscription),
      paymentSubscriptions,
      coachingEnd,
    });

    // act
    await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(coachingEnd.coachingEnds).not.toHaveBeenCalled();
  });

  it("reports the refund email as failed when the client cannot be read", async () => {
    // arrange
    const incidents = createIncidents();
    const notifications = createNotifications();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(subscriptionOf()),
      clients: createClients(null),
      notifications,
      incidents,
    });

    // act
    await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(notifications.notifyRefundDue).not.toHaveBeenCalled();
    expect(incidents.refundNotificationFailed).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
    });
  });

  it("finds nothing to cancel for a subject bound to no client", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    const paymentSubscriptions = createPaymentSubscriptions();
    const cancelSubscriptionUseCase = cancelUseCase({
      now: DAY_13,
      subscriptions,
      paymentSubscriptions,
      clientReach: createClientReach(null),
    });

    // act
    const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "not_found" });
    expect(subscriptions.findCurrentForClient).not.toHaveBeenCalled();
    expect(paymentSubscriptions.endNow).not.toHaveBeenCalled();
  });

  describe("a cancellation whose access end has passed or moved", () => {
    const ONE_DAY = 24 * 60 * 60 * 1000;
    const DAY_ONE = DAY_14;
    const DELIVERED_PAID_THROUGH = new Date("2027-01-16T10:00:00.000Z");

    it("ends the provider's subscription now for a cancellation whose access end has passed", async () => {
      // arrange
      const now = new Date(ACCESS_END.getTime() + ONE_DAY);
      const subscriptions = createSubscriptions(subscriptionOf());
      const paymentSubscriptions = createPaymentSubscriptions();
      const cancelSubscriptionUseCase = cancelUseCase({
        now,
        subscriptions,
        paymentSubscriptions,
      });

      // act
      const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

      // assert
      expect(result).toEqual({
        status: "cancelled",
        rule: "no-refund-ends-now",
        subscription: snapshotOf({
          status: "ended",
          cancelledAt: now,
          accessEndsAt: now,
        }),
        refundDue: false,
      });
      expect(paymentSubscriptions.endNow).toHaveBeenCalledTimes(1);
      expect(paymentSubscriptions.endNow).toHaveBeenCalledWith("sub_1");
      expect(paymentSubscriptions.endAt).not.toHaveBeenCalled();
    });

    it("tells the provider the new end date when a publication moved her paid-through while she was cancelling", async () => {
      // arrange
      const current = subscriptionOf();
      const delivered = current.programDelivered(DAY_ONE);
      const subscriptions = createSubscriptions(current);
      subscriptions.findCurrentForClient
        .mockResolvedValueOnce(current)
        .mockResolvedValueOnce(delivered);
      subscriptions.save
        .mockResolvedValueOnce("stale")
        .mockResolvedValueOnce("saved");
      const paymentSubscriptions = createPaymentSubscriptions();
      const cancelSubscriptionUseCase = cancelUseCase({
        now: DAY_14,
        subscriptions,
        paymentSubscriptions,
      });

      // act
      const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

      // assert
      expect(result).toMatchObject({
        status: "cancelled",
        rule: "no-refund",
        subscription: {
          status: "cancelled",
          accessEndsAt: DELIVERED_PAID_THROUGH,
        },
      });
      expect(paymentSubscriptions.endAt).toHaveBeenCalledTimes(2);
      expect(paymentSubscriptions.endAt).toHaveBeenNthCalledWith(1, {
        paymentSubscriptionId: "sub_1",
        at: ACCESS_END,
      });
      expect(paymentSubscriptions.endAt).toHaveBeenNthCalledWith(2, {
        paymentSubscriptionId: "sub_1",
        at: DELIVERED_PAID_THROUGH,
      });
      expect(subscriptions.save).toHaveBeenLastCalledWith({
        subscription: CoachingSubscription.reconstitute(
          snapshotOf({
            status: "cancelled",
            dayOne: DAY_ONE,
            paidThrough: DELIVERED_PAID_THROUGH,
            cancelledAt: DAY_14,
            accessEndsAt: DELIVERED_PAID_THROUGH,
          }),
        ),
        previous: delivered,
      });
    });

    it("does not instruct the provider again when the re-decided end is the same", async () => {
      // arrange
      const current = subscriptionOf();
      const flagged = subscriptionOf({ paymentProblemSince: DAY_13 });
      const subscriptions = createSubscriptions(current);
      subscriptions.findCurrentForClient
        .mockResolvedValueOnce(current)
        .mockResolvedValueOnce(flagged);
      subscriptions.save
        .mockResolvedValueOnce("stale")
        .mockResolvedValueOnce("saved");
      const paymentSubscriptions = createPaymentSubscriptions();
      const cancelSubscriptionUseCase = cancelUseCase({
        now: DAY_14,
        subscriptions,
        paymentSubscriptions,
      });

      // act
      const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

      // assert
      expect(result).toMatchObject({ status: "cancelled", rule: "no-refund" });
      expect(paymentSubscriptions.endAt).toHaveBeenCalledTimes(1);
      expect(paymentSubscriptions.endNow).not.toHaveBeenCalled();
    });

    it("keeps her coaching ended at once when a publication moved her paid-through after the provider ended it", async () => {
      // arrange
      const now = new Date(ACCESS_END.getTime() + ONE_DAY);
      const current = subscriptionOf();
      const delivered = current.programDelivered(DAY_ONE);
      const subscriptions = createSubscriptions(current);
      subscriptions.findCurrentForClient
        .mockResolvedValueOnce(current)
        .mockResolvedValueOnce(delivered);
      subscriptions.save
        .mockResolvedValueOnce("stale")
        .mockResolvedValueOnce("saved");
      const paymentSubscriptions = createPaymentSubscriptions();
      const cancelSubscriptionUseCase = cancelUseCase({
        now,
        subscriptions,
        paymentSubscriptions,
      });
      const endedAtOnce = snapshotOf({
        status: "ended",
        dayOne: DAY_ONE,
        paidThrough: DELIVERED_PAID_THROUGH,
        cancelledAt: now,
        accessEndsAt: now,
      });

      // act
      const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

      // assert
      expect(result).toEqual({
        status: "cancelled",
        rule: "no-refund-ends-now",
        subscription: endedAtOnce,
        refundDue: false,
      });
      expect(paymentSubscriptions.endNow).toHaveBeenCalledTimes(1);
      expect(paymentSubscriptions.endAt).not.toHaveBeenCalled();
      expect(subscriptions.save).toHaveBeenLastCalledWith({
        subscription: CoachingSubscription.reconstitute(endedAtOnce),
        previous: delivered,
      });
    });

    it("answers provider_unavailable and saves nothing when the second instruction fails", async () => {
      // arrange
      const failure = new Error("provider down");
      const current = subscriptionOf();
      const delivered = current.programDelivered(DAY_ONE);
      const subscriptions = createSubscriptions(current);
      subscriptions.findCurrentForClient
        .mockResolvedValueOnce(current)
        .mockResolvedValueOnce(delivered);
      subscriptions.save.mockResolvedValueOnce("stale");
      const paymentSubscriptions = createPaymentSubscriptions();
      paymentSubscriptions.endAt
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(failure);
      const incidents = createIncidents();
      const coachingEnd = createCoachingEnd();
      const cancelSubscriptionUseCase = cancelUseCase({
        now: DAY_14,
        subscriptions,
        paymentSubscriptions,
        incidents,
        coachingEnd,
      });

      // act
      const result = await cancelSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

      // assert
      expect(result).toEqual({ status: "provider_unavailable" });
      expect(subscriptions.save).toHaveBeenCalledTimes(1);
      expect(incidents.subscriptionCancellationFailed).toHaveBeenCalledWith({
        subscriptionId: "subscription-1",
        rule: "no-refund",
        error: failure,
      });
      expect(incidents.subscriptionCancelled).not.toHaveBeenCalled();
      expect(coachingEnd.coachingEnds).not.toHaveBeenCalled();
    });
  });
});

describe("StartProgramNowUseCase", () => {
  function startNowUseCase(options: {
    now: Date;
    subscriptions: ReturnType<typeof createSubscriptions>;
    incidents?: ReturnType<typeof createIncidents>;
    clientReach?: ReturnType<typeof createClientReach>;
    coachingPeriod?: ReturnType<typeof createCoachingPeriod>;
  }) {
    return new StartProgramNowUseCase({
      clockPort: clockAt(options.now),
      coachingPeriods: [options.coachingPeriod ?? createCoachingPeriod()],
      coachingSubscriptionIncidentsPort: options.incidents ?? createIncidents(),
      signedInSubscriptions: signedInOf(
        options.subscriptions,
        options.clientReach,
      ),
      coachingSubscriptionsPort: options.subscriptions,
    });
  }

  it("turns her waiting path into an immediate start", async () => {
    // arrange
    const current = subscriptionOf();
    const subscriptions = createSubscriptions(current);
    const incidents = createIncidents();
    const startProgramNowUseCase = startNowUseCase({
      now: DAY_13,
      subscriptions,
      incidents,
    });

    // act
    const result = await startProgramNowUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "started" });
    expect(subscriptions.findCurrentForClient).toHaveBeenCalledWith(CLIENT_ID);
    expect(subscriptions.save).toHaveBeenCalledWith({
      subscription: subscriptionOf({
        startChoice: "immediate",
        programStartsAt: DAY_13,
      }),
      previous: current,
    });
    expect(incidents.programStartedNow).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
    });
  });

  it.each([
    ["once the window has closed", subscriptionOf(), DAY_14, "outside-window"],
    [
      "once ended",
      subscriptionOf({ status: "ended", accessEndsAt: DAY_13 }),
      DAY_13,
      "ended",
    ],
  ] as const)("refuses %s", async (_label, current, now, reason) => {
    // arrange
    const subscriptions = createSubscriptions(current);
    const startProgramNowUseCase = startNowUseCase({ now, subscriptions });

    // act
    const result = await startProgramNowUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "refused", reason });
    expect(subscriptions.save).not.toHaveBeenCalled();
  });

  it("tells check-ins her program started now after saving it", async () => {
    // arrange
    const coachingPeriod = createCoachingPeriod();
    const subscriptions = createSubscriptions(subscriptionOf());
    const startProgramNowUseCase = startNowUseCase({
      now: DAY_13,
      subscriptions,
      coachingPeriod,
    });

    // act
    await startProgramNowUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(coachingPeriod.programStarted).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      startsAt: DAY_13,
    });
    expect(subscriptions.save.mock.invocationCallOrder[0]).toBeLessThan(
      coachingPeriod.programStarted.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("keeps the start and reports it when check-ins cannot be told", async () => {
    // arrange
    const failure = new Error("check-ins down");
    const coachingPeriod = createCoachingPeriod();
    coachingPeriod.programStarted.mockRejectedValue(failure);
    const incidents = createIncidents();
    const startProgramNowUseCase = startNowUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(subscriptionOf()),
      coachingPeriod,
      incidents,
    });

    // act
    const result = await startProgramNowUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "started" });
    expect(incidents.coachingPeriodNotPropagated).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      clientId: CLIENT_ID,
      error: failure,
    });
  });

  it("tells nobody when the start is refused", async () => {
    // arrange
    const coachingPeriod = createCoachingPeriod();
    const startProgramNowUseCase = startNowUseCase({
      now: DAY_14,
      subscriptions: createSubscriptions(subscriptionOf()),
      coachingPeriod,
    });

    // act
    await startProgramNowUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(coachingPeriod.programStarted).not.toHaveBeenCalled();
  });

  it("finds nothing to start for a subject with no subscription", async () => {
    // arrange
    const startProgramNowUseCase = startNowUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(null),
    });

    // act
    const result = await startProgramNowUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "not_found" });
  });

  it("finds nothing to start for a subject bound to no client", async () => {
    // arrange
    const clientReach = createClientReach(null);
    const subscriptions = createSubscriptions(subscriptionOf());
    const startProgramNowUseCase = startNowUseCase({
      now: DAY_13,
      subscriptions,
      clientReach,
    });

    // act
    const result = await startProgramNowUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(result).toEqual({ status: "not_found" });
    expect(clientReach.clientIdOf).toHaveBeenCalledWith(AUTH_SUBJECT_ID);
    expect(subscriptions.findCurrentForClient).not.toHaveBeenCalled();
  });

  it("re-reads once when the subscription changed meanwhile, then fails on a second change", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    subscriptions.save.mockResolvedValue("stale");
    const startProgramNowUseCase = startNowUseCase({
      now: DAY_13,
      subscriptions,
    });

    // act
    const starting = startProgramNowUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    await expect(starting).rejects.toThrow();
    expect(subscriptions.findCurrentForClient).toHaveBeenCalledTimes(2);
  });
});

describe("OpenPaymentMethodSessionUseCase", () => {
  function openUseCase(options: {
    now: Date;
    subscriptions: ReturnType<typeof createSubscriptions>;
    paymentSubscriptions?: ReturnType<typeof createPaymentSubscriptions>;
    incidents?: ReturnType<typeof createIncidents>;
    clientReach?: ReturnType<typeof createClientReach>;
  }) {
    return new OpenPaymentMethodSessionUseCase({
      clockPort: clockAt(options.now),
      coachingSubscriptionIncidentsPort: options.incidents ?? createIncidents(),
      paymentSubscriptionsPort:
        options.paymentSubscriptions ?? createPaymentSubscriptions(),
      signedInSubscriptions: signedInOf(
        options.subscriptions,
        options.clientReach,
      ),
    });
  }

  it("opens a payment-method session for her own customer that returns to the given address", async () => {
    // arrange
    const paymentSubscriptions = createPaymentSubscriptions();
    const incidents = createIncidents();
    const openPaymentMethodSessionUseCase = openUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(subscriptionOf()),
      paymentSubscriptions,
      incidents,
    });

    // act
    const result = await openPaymentMethodSessionUseCase.execute({
      authSubjectId: AUTH_SUBJECT_ID,
      returnUrl: RETURN_URL,
    });

    // assert
    expect(result).toEqual({
      status: "opened",
      url: "https://billing.example/session",
    });
    expect(paymentSubscriptions.openPaymentMethodSession).toHaveBeenCalledWith({
      paymentCustomerId: "cus_1",
      returnUrl: RETURN_URL,
    });
    expect(incidents.paymentMethodSessionOpened).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
    });
  });

  it("refuses once the subscription has ended", async () => {
    // arrange
    const paymentSubscriptions = createPaymentSubscriptions();
    const openPaymentMethodSessionUseCase = openUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(
        subscriptionOf({ status: "ended", accessEndsAt: DAY_13 }),
      ),
      paymentSubscriptions,
    });

    // act
    const result = await openPaymentMethodSessionUseCase.execute({
      authSubjectId: AUTH_SUBJECT_ID,
      returnUrl: RETURN_URL,
    });

    // assert
    expect(result).toEqual({ status: "ended" });
    expect(
      paymentSubscriptions.openPaymentMethodSession,
    ).not.toHaveBeenCalled();
  });

  it("finds no session for a subject with no subscription", async () => {
    // arrange
    const openPaymentMethodSessionUseCase = openUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(null),
    });

    // act
    const result = await openPaymentMethodSessionUseCase.execute({
      authSubjectId: AUTH_SUBJECT_ID,
      returnUrl: RETURN_URL,
    });

    // assert
    expect(result).toEqual({ status: "not_found" });
  });

  it("finds no session for a subject bound to no client", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    const openPaymentMethodSessionUseCase = openUseCase({
      now: DAY_13,
      subscriptions,
      clientReach: createClientReach(null),
    });

    // act
    const result = await openPaymentMethodSessionUseCase.execute({
      authSubjectId: AUTH_SUBJECT_ID,
      returnUrl: RETURN_URL,
    });

    // assert
    expect(result).toEqual({ status: "not_found" });
    expect(subscriptions.findCurrentForClient).not.toHaveBeenCalled();
  });

  it("answers provider_unavailable when the provider fails", async () => {
    // arrange
    const paymentSubscriptions = createPaymentSubscriptions();
    paymentSubscriptions.openPaymentMethodSession.mockRejectedValue(
      new Error("down"),
    );
    const openPaymentMethodSessionUseCase = openUseCase({
      now: DAY_13,
      subscriptions: createSubscriptions(subscriptionOf()),
      paymentSubscriptions,
    });

    // act
    const result = await openPaymentMethodSessionUseCase.execute({
      authSubjectId: AUTH_SUBJECT_ID,
      returnUrl: RETURN_URL,
    });

    // assert
    expect(result).toEqual({ status: "provider_unavailable" });
  });
});

describe("ReadClientSubscriptionUseCase", () => {
  it("reads her subscription with the rules that apply now", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: createCards(null),
      clockPort: clockAt(DAY_13),
      signedInSubscriptions: signedInOf(subscriptions),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toEqual({
      subscription: snapshotOf(),
      status: "not-started",
      cancellationRule: "full-refund",
      withdrawalDeadline: WITHDRAWAL_DEADLINE,
      paidThrough: ACCESS_END,
      renewsAt: null,
      refundOnCancellationCents: 44700,
      startNowUntil: WITHDRAWAL_DEADLINE,
      paymentProblem: false,
      refundDue: false,
      card: null,
    });
    expect(subscriptions.findCurrentForClient).toHaveBeenCalledWith(CLIENT_ID);
  });

  it("reads her paid-through as the day she renews once she is Active", async () => {
    // arrange
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: createCards(null),
      clockPort: clockAt(DAY_14),
      signedInSubscriptions: signedInOf(
        createSubscriptions(subscriptionOf().programDelivered(DAY_13)),
      ),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toMatchObject({
      status: "active",
      renewsAt: new Date("2027-01-15T10:00:00.000Z"),
    });
  });

  it("reads the immediate path within the 14 days as a cancellation without a refund", async () => {
    // arrange
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: createCards(null),
      clockPort: clockAt(DAY_13),
      signedInSubscriptions: signedInOf(
        createSubscriptions(subscriptionOf({ startChoice: "immediate" })),
      ),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toMatchObject({
      cancellationRule: "no-refund",
      refundOnCancellationCents: 0,
      startNowUntil: null,
    });
  });

  it("reads the waiting path at its withdrawal deadline with no start now", async () => {
    // arrange
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: createCards(null),
      clockPort: clockAt(DAY_14),
      signedInSubscriptions: signedInOf(createSubscriptions(subscriptionOf())),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toMatchObject({
      cancellationRule: "no-refund",
      startNowUntil: null,
    });
  });

  it("reads an ended subscription with a refund still owed", async () => {
    // arrange
    const refund = RefundDue.full({ amountCents: 44700, cancelledAt: DAY_13 });
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: createCards(null),
      clockPort: clockAt(DAY_14),
      signedInSubscriptions: signedInOf(
        createSubscriptions(
          subscriptionOf({
            status: "ended",
            cancelledAt: DAY_13,
            accessEndsAt: DAY_13,
            refund: refund.toSnapshot(),
          }),
        ),
      ),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toMatchObject({
      status: "ended",
      cancellationRule: "none",
      startNowUntil: null,
      refundDue: true,
    });
  });

  it("reads a payment problem the provider flagged", async () => {
    // arrange
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: createCards(null),
      clockPort: clockAt(DAY_13),
      signedInSubscriptions: signedInOf(
        createSubscriptions(subscriptionOf({ paymentProblemSince: DAY_13 })),
      ),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toMatchObject({ paymentProblem: true });
  });

  it("reads the card on file of her payment customer", async () => {
    // arrange
    const card = PaymentCard.of({
      brand: "visa",
      lastFour: "4242",
      expiryMonth: 12,
      expiryYear: 2034,
      paymentMethodId: "pm_visa",
    });
    const cards = createCards(card);
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: cards,
      clockPort: clockAt(DAY_13),
      signedInSubscriptions: signedInOf(createSubscriptions(subscriptionOf())),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toMatchObject({ card: card.toSnapshot() });
    expect(cards.findByPaymentCustomerId).toHaveBeenCalledWith("cus_1");
  });

  it("reads nothing for a subject with no subscription", async () => {
    // arrange
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: createCards(null),
      clockPort: clockAt(DAY_13),
      signedInSubscriptions: signedInOf(createSubscriptions(null)),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toBeNull();
  });

  it("reads nothing for a subject bound to no client", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    const readClientSubscriptionUseCase = new ReadClientSubscriptionUseCase({
      paymentCardsPort: createCards(null),
      clockPort: clockAt(DAY_13),
      signedInSubscriptions: signedInOf(subscriptions, createClientReach(null)),
    });

    // act
    const reading =
      await readClientSubscriptionUseCase.execute(AUTH_SUBJECT_ID);

    // assert
    expect(reading).toBeNull();
    expect(subscriptions.findCurrentForClient).not.toHaveBeenCalled();
  });
});

describe("ReconcileSubscriptionEventUseCase", () => {
  const OCCURRED_AT = new Date("2026-10-20T10:00:00.000Z");
  const PAID_PERIOD_END_FROM_DAY_13 = new Date("2027-01-15T10:00:00.000Z");
  const RECORDED = {
    status: "recorded",
    clientId: CLIENT_ID,
    renewalConfirmationAwaited: false,
  };
  const LIFTED: SubscriptionEvent = {
    kind: "end-lifted",
    paymentSubscriptionId: "sub_1",
    occurredAt: OCCURRED_AT,
  };

  function reconcileUseCase(options: {
    subscriptions: ReturnType<typeof createSubscriptions>;
    incidents?: ReturnType<typeof createIncidents>;
    coachingEnd?: ReturnType<typeof createCoachingEnd>;
    coachingPeriod?: ReturnType<typeof createCoachingPeriod>;
  }) {
    return new ReconcileSubscriptionEventUseCase({
      coachingEnds: [options.coachingEnd ?? createCoachingEnd()],
      coachingPeriods: [options.coachingPeriod ?? createCoachingPeriod()],
      coachingSubscriptionIncidentsPort: options.incidents ?? createIncidents(),
      coachingSubscriptionsPort: options.subscriptions,
    });
  }

  it.each<
    [string, CoachingSubscription, SubscriptionEvent, CoachingSubscription]
  >([
    [
      "a scheduled end",
      subscriptionOf(),
      {
        kind: "end-scheduled",
        paymentSubscriptionId: "sub_1",
        endsAt: ACCESS_END,
        occurredAt: OCCURRED_AT,
      },
      subscriptionOf({
        status: "cancelled",
        cancelledAt: OCCURRED_AT,
        accessEndsAt: ACCESS_END,
      }),
    ],
    [
      "a lifted end",
      subscriptionOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
      }),
      {
        kind: "end-lifted",
        paymentSubscriptionId: "sub_1",
        occurredAt: OCCURRED_AT,
      },
      subscriptionOf(),
    ],
    [
      "an end",
      subscriptionOf(),
      { kind: "ended", paymentSubscriptionId: "sub_1", endedAt: OCCURRED_AT },
      subscriptionOf({
        status: "ended",
        cancelledAt: OCCURRED_AT,
        accessEndsAt: OCCURRED_AT,
      }),
    ],
    [
      "a payment problem",
      subscriptionOf(),
      {
        kind: "payment-problem",
        paymentSubscriptionId: "sub_1",
        occurredAt: OCCURRED_AT,
      },
      subscriptionOf({ paymentProblemSince: OCCURRED_AT }),
    ],
    [
      "a recovered payment",
      subscriptionOf({ paymentProblemSince: DAY_13 }),
      {
        kind: "payment-recovered",
        paymentSubscriptionId: "sub_1",
        occurredAt: OCCURRED_AT,
      },
      subscriptionOf(),
    ],
    [
      "a paid renewal",
      subscriptionOf({ paymentProblemSince: DAY_13 }),
      {
        kind: "renewal-paid",
        paymentSubscriptionId: "sub_1",
        paidThrough: RENEWED_THROUGH,
        occurredAt: OCCURRED_AT,
      },
      subscriptionOf({ paidThrough: RENEWED_THROUGH }),
    ],
    [
      "a paid renewal after day 1",
      subscriptionOf({ status: "active", dayOne: DAY_13 }),
      {
        kind: "renewal-paid",
        paymentSubscriptionId: "sub_1",
        paidThrough: RENEWED_THROUGH,
        occurredAt: OCCURRED_AT,
      },
      subscriptionOf({
        status: "active",
        dayOne: DAY_13,
        paidThrough: RENEWED_THROUGH,
        renewalConfirmedAt: OCCURRED_AT,
      }),
    ],
  ])(
    "mirrors %s and records the event once with the change",
    async (_label, current, event, expected) => {
      // arrange
      const subscriptions = createSubscriptions(current);
      const incidents = createIncidents();
      const reconcileSubscriptionEventUseCase = reconcileUseCase({
        subscriptions,
        incidents,
      });

      // act
      const result = await reconcileSubscriptionEventUseCase.execute({
        eventId: "evt_1",
        event,
      });

      // assert
      expect(result).toEqual(RECORDED);
      expect(subscriptions.findByPaymentSubscriptionId).toHaveBeenCalledWith(
        "sub_1",
      );
      expect(subscriptions.saveForEvent).toHaveBeenCalledWith({
        eventId: "evt_1",
        subscription: expected,
        previous: current,
      });
      expect(incidents.subscriptionEventReconciled).toHaveBeenCalledWith({
        eventId: "evt_1",
        eventKind: event.kind,
        paymentReference: "sub_1",
        outcome: "recorded",
      });
    },
  );

  it("settles the refund owed on the subscription whose payment was refunded and reports it settled", async () => {
    // arrange
    const refund = RefundDue.full({ amountCents: 44700, cancelledAt: DAY_13 });
    const current = subscriptionOf({
      status: "ended",
      cancelledAt: DAY_13,
      accessEndsAt: DAY_13,
      refund: refund.toSnapshot(),
    });
    const subscriptions = createSubscriptions(current);
    const incidents = createIncidents();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
      incidents,
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_2",
      event: {
        kind: "charge-refunded",
        paymentIntentId: "pi_1",
        refundedCents: 44700,
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(result).toEqual(RECORDED);
    expect(subscriptions.findByPaymentIntentId).toHaveBeenCalledWith("pi_1");
    expect(subscriptions.findCurrentByPaymentCustomerId).not.toHaveBeenCalled();
    expect(subscriptions.saveForEvent).toHaveBeenCalledWith({
      eventId: "evt_2",
      subscription: current.settleRefund({
        refundedCents: 44700,
        at: OCCURRED_AT,
      }),
      previous: current,
    });
    expect(incidents.refundSettled).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      refundedCents: 44700,
    });
  });

  it("does not report a partial refund as settled", async () => {
    // arrange
    const refund = RefundDue.full({ amountCents: 44700, cancelledAt: DAY_13 });
    const subscriptions = createSubscriptions(
      subscriptionOf({
        status: "ended",
        cancelledAt: DAY_13,
        accessEndsAt: DAY_13,
        refund: refund.toSnapshot(),
      }),
    );
    const incidents = createIncidents();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
      incidents,
    });

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_2",
      event: {
        kind: "charge-refunded",
        paymentIntentId: "pi_1",
        refundedCents: 10000,
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(incidents.refundSettled).not.toHaveBeenCalled();
  });

  it("acknowledges an event for an unknown subscription without saving and reports it", async () => {
    // arrange
    const subscriptions = createSubscriptions(null);
    const incidents = createIncidents();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
      incidents,
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_3",
      event: {
        kind: "ended",
        paymentSubscriptionId: "sub_unknown",
        endedAt: OCCURRED_AT,
      },
    });

    // assert
    expect(result).toEqual({ status: "ignored" });
    expect(subscriptions.saveForEvent).not.toHaveBeenCalled();
    expect(incidents.subscriptionEventReconciled).toHaveBeenCalledWith({
      eventId: "evt_3",
      eventKind: "ended",
      paymentReference: "sub_unknown",
      outcome: "unknown-subscription",
    });
  });

  it("acknowledges a refund of a payment no subscription owns without saving and reports it", async () => {
    // arrange
    const subscriptions = createSubscriptions(null);
    const incidents = createIncidents();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
      incidents,
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_4",
      event: {
        kind: "charge-refunded",
        paymentIntentId: "pi_unknown",
        refundedCents: 10000,
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(result).toEqual({ status: "ignored" });
    expect(subscriptions.saveForEvent).not.toHaveBeenCalled();
    expect(incidents.subscriptionEventReconciled).toHaveBeenCalledWith({
      eventId: "evt_4",
      eventKind: "charge-refunded",
      paymentReference: "pi_unknown",
      outcome: "unknown-subscription",
    });
  });

  it("answers duplicate for a redelivered event", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    subscriptions.saveForEvent.mockResolvedValue("duplicate");
    const incidents = createIncidents();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
      incidents,
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "ended",
        paymentSubscriptionId: "sub_1",
        endedAt: OCCURRED_AT,
      },
    });

    // assert
    expect(result).toEqual({ status: "duplicate" });
    expect(incidents.subscriptionEventReconciled).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: "duplicate" }),
    );
  });

  it("re-reads and re-decides once when a cancellation changed the subscription meanwhile", async () => {
    // arrange
    const cancelled = subscriptionOf({
      status: "cancelled",
      cancelledAt: DAY_14,
      accessEndsAt: ACCESS_END,
    });
    const subscriptions = createSubscriptions(subscriptionOf());
    subscriptions.findByPaymentSubscriptionId
      .mockResolvedValueOnce(subscriptionOf())
      .mockResolvedValueOnce(cancelled);
    subscriptions.saveForEvent
      .mockResolvedValueOnce("stale")
      .mockResolvedValueOnce("recorded");
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_4",
      event: {
        kind: "payment-problem",
        paymentSubscriptionId: "sub_1",
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(result).toEqual(RECORDED);
    expect(subscriptions.saveForEvent).toHaveBeenLastCalledWith({
      eventId: "evt_4",
      subscription: cancelled.flagPaymentProblem(OCCURRED_AT),
      previous: cancelled,
    });
  });

  it.each<[string, CoachingSubscription, SubscriptionEvent, Date]>([
    [
      "a scheduled end",
      subscriptionOf(),
      {
        kind: "end-scheduled",
        paymentSubscriptionId: "sub_1",
        endsAt: ACCESS_END,
        occurredAt: OCCURRED_AT,
      },
      ACCESS_END,
    ],
    [
      "an end",
      subscriptionOf(),
      { kind: "ended", paymentSubscriptionId: "sub_1", endedAt: OCCURRED_AT },
      OCCURRED_AT,
    ],
    [
      "the provider's echo of her own cancellation",
      subscriptionOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
      }),
      {
        kind: "end-scheduled",
        paymentSubscriptionId: "sub_1",
        endsAt: ACCESS_END,
        occurredAt: OCCURRED_AT,
      },
      ACCESS_END,
    ],
  ])(
    "tells check-ins her coaching end once %s is recorded",
    async (_label, current, event, endsAt) => {
      // arrange
      const coachingEnd = createCoachingEnd();
      const reconcileSubscriptionEventUseCase = reconcileUseCase({
        subscriptions: createSubscriptions(current),
        coachingEnd,
      });

      // act
      await reconcileSubscriptionEventUseCase.execute({
        eventId: "evt_1",
        event,
      });

      // assert
      expect(coachingEnd.coachingEnds).toHaveBeenCalledWith({
        clientId: "client-1",
        endsAt,
      });
    },
  );

  it("tells check-ins her paid-through date once a paid renewal is recorded", async () => {
    // arrange
    const coachingPeriod = createCoachingPeriod();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions: createSubscriptions(subscriptionOf()),
      coachingPeriod,
    });

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "renewal-paid",
        paymentSubscriptionId: "sub_1",
        paidThrough: RENEWED_THROUGH,
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(coachingPeriod.paidThroughExtended).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      paidThrough: RENEWED_THROUGH,
    });
  });

  it("tells check-ins nothing for a redelivered renewal", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    subscriptions.saveForEvent.mockResolvedValue("duplicate");
    const coachingPeriod = createCoachingPeriod();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
      coachingPeriod,
    });

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "renewal-paid",
        paymentSubscriptionId: "sub_1",
        paidThrough: RENEWED_THROUGH,
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(coachingPeriod.paidThroughExtended).not.toHaveBeenCalled();
  });

  it("tells check-ins no paid-through date for an event that is not a renewal", async () => {
    // arrange
    const coachingPeriod = createCoachingPeriod();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions: createSubscriptions(
        subscriptionOf({ paymentProblemSince: DAY_13 }),
      ),
      coachingPeriod,
    });

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "payment-recovered",
        paymentSubscriptionId: "sub_1",
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(coachingPeriod.paidThroughExtended).not.toHaveBeenCalled();
  });

  it("keeps the recorded renewal and reports it when check-ins cannot be told", async () => {
    // arrange
    const failure = new Error("check-ins down");
    const coachingPeriod = createCoachingPeriod();
    coachingPeriod.paidThroughExtended.mockRejectedValue(failure);
    const incidents = createIncidents();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions: createSubscriptions(subscriptionOf()),
      coachingPeriod,
      incidents,
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "renewal-paid",
        paymentSubscriptionId: "sub_1",
        paidThrough: RENEWED_THROUGH,
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(result).toEqual(RECORDED);
    expect(incidents.coachingPeriodNotPropagated).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      clientId: CLIENT_ID,
      error: failure,
    });
  });

  it("tells check-ins nothing when a scheduled end is lifted", async () => {
    // arrange
    const coachingEnd = createCoachingEnd();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions: createSubscriptions(
        subscriptionOf({
          status: "cancelled",
          cancelledAt: DAY_14,
          accessEndsAt: ACCESS_END,
        }),
      ),
      coachingEnd,
    });

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "end-lifted",
        paymentSubscriptionId: "sub_1",
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(coachingEnd.coachingEnds).not.toHaveBeenCalled();
  });

  it("tells check-ins nothing for a redelivered end", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    subscriptions.saveForEvent.mockResolvedValue("duplicate");
    const coachingEnd = createCoachingEnd();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
      coachingEnd,
    });

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "ended",
        paymentSubscriptionId: "sub_1",
        endedAt: OCCURRED_AT,
      },
    });

    // assert
    expect(coachingEnd.coachingEnds).not.toHaveBeenCalled();
  });

  it("tells check-ins nothing for an event on coaching that has no end", async () => {
    // arrange
    const coachingEnd = createCoachingEnd();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions: createSubscriptions(subscriptionOf()),
      coachingEnd,
    });

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "payment-problem",
        paymentSubscriptionId: "sub_1",
        occurredAt: OCCURRED_AT,
      },
    });

    // assert
    expect(coachingEnd.coachingEnds).not.toHaveBeenCalled();
  });

  it("keeps the recorded end and reports it when the coaching end cannot be propagated", async () => {
    // arrange
    const failure = new Error("check-ins down");
    const coachingEnd = createCoachingEnd();
    coachingEnd.coachingEnds.mockRejectedValue(failure);
    const incidents = createIncidents();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions: createSubscriptions(subscriptionOf()),
      coachingEnd,
      incidents,
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: {
        kind: "ended",
        paymentSubscriptionId: "sub_1",
        endedAt: OCCURRED_AT,
      },
    });

    // assert
    expect(result).toEqual(RECORDED);
    expect(incidents.coachingEndNotPropagated).toHaveBeenCalledWith({
      subscriptionId: "subscription-1",
      clientId: "client-1",
      endsAt: OCCURRED_AT,
      error: failure,
    });
  });

  it.each<[string, SubscriptionEvent[]]>([
    [
      "a scheduled end arriving after the end",
      [
        {
          kind: "ended",
          paymentSubscriptionId: "sub_1",
          endedAt: OCCURRED_AT,
        },
        {
          kind: "end-scheduled",
          paymentSubscriptionId: "sub_1",
          endsAt: ACCESS_END,
          occurredAt: DAY_14,
        },
      ],
    ],
    [
      "a recovered payment arriving after the end",
      [
        {
          kind: "ended",
          paymentSubscriptionId: "sub_1",
          endedAt: OCCURRED_AT,
        },
        {
          kind: "payment-recovered",
          paymentSubscriptionId: "sub_1",
          occurredAt: DAY_14,
        },
      ],
    ],
  ])(
    "leaves the standing equal to the saved subscription's after %s",
    async (_label, events) => {
      // arrange
      const subscriptions = createSubscriptions(subscriptionOf());
      let saved = subscriptionOf();
      subscriptions.findByPaymentSubscriptionId.mockImplementation(() =>
        Promise.resolve(saved),
      );
      subscriptions.saveForEvent.mockImplementation((change) => {
        saved = change.subscription;
        return Promise.resolve("recorded");
      });
      const reconcileSubscriptionEventUseCase = reconcileUseCase({
        subscriptions,
      });

      // act
      for (const [index, event] of events.entries()) {
        await reconcileSubscriptionEventUseCase.execute({
          eventId: `evt_${index}`,
          event,
        });
      }

      // assert
      const lastSaved = subscriptions.saveForEvent.mock.lastCall?.[0];
      expect(lastSaved?.subscription.standing().toSnapshot()).toEqual(
        saved.standing().toSnapshot(),
      );
      expect(saved.standing().toSnapshot()).toEqual({
        status: "ended",
        accessEndsAt: OCCURRED_AT,
        refundDue: false,
        bundleMonths: 3,
        programStartsAt: WITHDRAWAL_DEADLINE,
        paidThrough: ACCESS_END,
      });
    },
  );

  it("answers that the renewal start is awaited when a lifted cancellation leaves her Active without the provider's confirmation", async () => {
    // arrange
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions: createSubscriptions(
        subscriptionOf({
          status: "cancelled",
          cancelledAt: DAY_14,
          accessEndsAt: ACCESS_END,
          dayOne: DAY_13,
        }),
      ),
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: LIFTED,
    });

    // assert
    expect(result).toEqual({
      status: "recorded",
      clientId: CLIENT_ID,
      renewalConfirmationAwaited: true,
    });
  });

  it.each<[string, CoachingSubscription, SubscriptionEvent]>([
    [
      "a lift that returns her to not started",
      subscriptionOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
      }),
      LIFTED,
    ],
    [
      "a lift that returns her to an Active the provider already confirmed",
      subscriptionOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
        dayOne: DAY_13,
        paidThrough: PAID_PERIOD_END_FROM_DAY_13,
        renewalConfirmedAt: DAY_13,
      }),
      LIFTED,
    ],
    [
      "a payment problem while she already awaits the provider's confirmation",
      subscriptionOf({
        status: "active",
        dayOne: DAY_13,
        paidThrough: PAID_PERIOD_END_FROM_DAY_13,
      }),
      {
        kind: "payment-problem",
        paymentSubscriptionId: "sub_1",
        occurredAt: OCCURRED_AT,
      },
    ],
    [
      "a paid renewal before day 1",
      subscriptionOf(),
      {
        kind: "renewal-paid",
        paymentSubscriptionId: "sub_1",
        paidThrough: RENEWED_THROUGH,
        occurredAt: OCCURRED_AT,
      },
    ],
    [
      "a scheduled end",
      subscriptionOf({
        status: "active",
        dayOne: DAY_13,
        paidThrough: PAID_PERIOD_END_FROM_DAY_13,
        renewalConfirmedAt: DAY_13,
      }),
      {
        kind: "end-scheduled",
        paymentSubscriptionId: "sub_1",
        endsAt: PAID_PERIOD_END_FROM_DAY_13,
        occurredAt: OCCURRED_AT,
      },
    ],
  ])(
    "answers no awaited renewal start for %s",
    async (_label, current, event) => {
      // arrange
      const reconcileSubscriptionEventUseCase = reconcileUseCase({
        subscriptions: createSubscriptions(current),
      });

      // act
      const result = await reconcileSubscriptionEventUseCase.execute({
        eventId: "evt_1",
        event,
      });

      // assert
      expect(result).toEqual(RECORDED);
    },
  );

  it("answers a redelivered lifted cancellation without her client id or an awaited renewal start", async () => {
    // arrange
    const subscriptions = createSubscriptions(
      subscriptionOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
        dayOne: DAY_13,
      }),
    );
    subscriptions.saveForEvent.mockResolvedValue("duplicate");
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
    });

    // act
    const result = await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: LIFTED,
    });

    // assert
    expect(result).toEqual({ status: "duplicate" });
  });

  it("asks the provider nothing when it records a lifted cancellation", async () => {
    // arrange
    const paymentSubscriptions = createPaymentSubscriptions();
    const subscriptions = createSubscriptions(
      subscriptionOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
        dayOne: DAY_13,
      }),
    );
    const ports = {
      coachingEnds: [createCoachingEnd()],
      coachingPeriods: [createCoachingPeriod()],
      coachingSubscriptionIncidentsPort: createIncidents(),
      coachingSubscriptionsPort: subscriptions,
      paymentSubscriptionsPort: paymentSubscriptions,
    };
    const reconcileSubscriptionEventUseCase =
      new ReconcileSubscriptionEventUseCase(ports);

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: LIFTED,
    });

    // assert
    for (const operation of Object.values(paymentSubscriptions)) {
      expect(operation).not.toHaveBeenCalled();
    }
  });

  it("tells check-ins her paid-through date once a lifted cancellation starts her paid period", async () => {
    // arrange
    const coachingPeriod = createCoachingPeriod();
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions: createSubscriptions(
        subscriptionOf({
          status: "cancelled",
          cancelledAt: DAY_14,
          accessEndsAt: ACCESS_END,
          dayOne: DAY_13,
        }),
      ),
      coachingPeriod,
    });

    // act
    await reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_1",
      event: LIFTED,
    });

    // assert
    expect(coachingPeriod.paidThroughExtended).toHaveBeenCalledWith({
      clientId: CLIENT_ID,
      paidThrough: PAID_PERIOD_END_FROM_DAY_13,
    });
  });

  it.each<[string, CoachingSubscription, SubscriptionEvent]>([
    [
      "a lift that leaves her paid-through as it was",
      subscriptionOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: PAID_PERIOD_END_FROM_DAY_13,
        dayOne: DAY_13,
        paidThrough: PAID_PERIOD_END_FROM_DAY_13,
        renewalConfirmedAt: DAY_13,
      }),
      LIFTED,
    ],
    [
      "a paid renewal through the date she is already paid through",
      subscriptionOf({ paidThrough: RENEWED_THROUGH }),
      {
        kind: "renewal-paid",
        paymentSubscriptionId: "sub_1",
        paidThrough: RENEWED_THROUGH,
        occurredAt: OCCURRED_AT,
      },
    ],
  ])(
    "tells check-ins no paid-through date for %s",
    async (_label, current, event) => {
      // arrange
      const coachingPeriod = createCoachingPeriod();
      const reconcileSubscriptionEventUseCase = reconcileUseCase({
        subscriptions: createSubscriptions(current),
        coachingPeriod,
      });

      // act
      await reconcileSubscriptionEventUseCase.execute({
        eventId: "evt_1",
        event,
      });

      // assert
      expect(coachingPeriod.paidThroughExtended).not.toHaveBeenCalled();
    },
  );

  it("fails the delivery so the provider redelivers when the subscription keeps changing", async () => {
    // arrange
    const subscriptions = createSubscriptions(subscriptionOf());
    subscriptions.saveForEvent.mockResolvedValue("stale");
    const reconcileSubscriptionEventUseCase = reconcileUseCase({
      subscriptions,
    });

    // act
    const reconciling = reconcileSubscriptionEventUseCase.execute({
      eventId: "evt_5",
      event: {
        kind: "ended",
        paymentSubscriptionId: "sub_1",
        endedAt: OCCURRED_AT,
      },
    });

    // assert
    await expect(reconciling).rejects.toThrow();
    expect(subscriptions.saveForEvent).toHaveBeenCalledTimes(2);
  });
});
