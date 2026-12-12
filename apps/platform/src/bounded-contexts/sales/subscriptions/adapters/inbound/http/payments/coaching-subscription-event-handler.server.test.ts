import type {
  ReconcileSubscriptionEventUseCase,
  SettleRenewalUseCase,
} from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type {
  PaymentRefund,
  PaymentSubscriptionChange,
} from "~/bounded-contexts/sales/shared/payments/adapters/outbound/payment-event-types.server";
import { describe, expect, it, vi } from "vitest";

import { CoachingSubscriptionEventHandler } from "./coaching-subscription-event-handler.server";

const OCCURRED_AT = new Date("2026-10-20T10:00:00.000Z");

type ReconcileAnswer = Awaited<
  ReturnType<ReconcileSubscriptionEventUseCase["execute"]>
>;

type ReconcileStatus = ReconcileAnswer["status"];

const RENEWAL_START_AWAITED: ReconcileAnswer = {
  status: "recorded",
  clientId: "client-1",
  renewalConfirmationAwaited: true,
};

const RECORDED: ReconcileAnswer = {
  status: "recorded",
  clientId: "client-1",
  renewalConfirmationAwaited: false,
};

const lift: PaymentSubscriptionChange = {
  kind: "subscription_state",
  subscriptionId: "sub_1",
  customerId: "cus_1",
  standing: "healthy",
  previousStanding: null,
  scheduledEndAt: null,
  scheduledEndChanged: true,
  endedAt: null,
  occurredAt: OCCURRED_AT,
};

const deletion: PaymentSubscriptionChange = {
  kind: "subscription_state",
  subscriptionId: "sub_1",
  customerId: "cus_1",
  standing: "ended",
  previousStanding: null,
  scheduledEndAt: null,
  scheduledEndChanged: false,
  endedAt: OCCURRED_AT,
  occurredAt: OCCURRED_AT,
};

const refund: PaymentRefund = {
  kind: "charge_refund",
  paymentIntentId: "pi_1",
  chargeCents: 44700,
  refundedCents: 44700,
  currency: "eur",
  refundedAt: OCCURRED_AT,
};

function answerOf(status: ReconcileStatus): ReconcileAnswer {
  return status === "recorded" ? RECORDED : { status };
}

function createHandler(answer: ReconcileAnswer = RECORDED) {
  const reconcile = vi.fn().mockResolvedValue(answer);
  const settle = vi.fn().mockResolvedValue(undefined);
  const coachingSubscriptionEventHandler = new CoachingSubscriptionEventHandler(
    {
      reconcileSubscriptionEventUseCase: {
        execute: reconcile,
      } as unknown as ReconcileSubscriptionEventUseCase,
      settleRenewalUseCase: {
        execute: settle,
      } satisfies Pick<SettleRenewalUseCase, "execute">,
    },
  );

  return { coachingSubscriptionEventHandler, reconcile, settle };
}

describe("CoachingSubscriptionEventHandler", () => {
  it("serves the coaching subscription purpose", () => {
    // arrange
    const { coachingSubscriptionEventHandler } = createHandler();

    // act
    const purpose = coachingSubscriptionEventHandler.purpose;

    // assert
    expect(purpose).toBe("coaching-subscription");
  });

  it.each<ReconcileStatus>(["recorded", "duplicate", "ignored"])(
    "reconciles a subscription change as its domain event and answers %s",
    async (status) => {
      // arrange
      const { coachingSubscriptionEventHandler, reconcile } = createHandler(
        answerOf(status),
      );

      // act
      const outcome = await coachingSubscriptionEventHandler.handle(
        "evt_1",
        deletion,
      );

      // assert
      expect(outcome).toBe(status);
      expect(reconcile).toHaveBeenCalledWith({
        eventId: "evt_1",
        event: {
          kind: "ended",
          paymentSubscriptionId: "sub_1",
          endedAt: OCCURRED_AT,
        },
      });
    },
  );

  it("reconciles a refunded charge against the refunded total of its payment intent", async () => {
    // arrange
    const { coachingSubscriptionEventHandler, reconcile } = createHandler();

    // act
    await coachingSubscriptionEventHandler.handle("evt_2", refund);

    // assert
    expect(reconcile).toHaveBeenCalledWith({
      eventId: "evt_2",
      event: {
        kind: "charge-refunded",
        paymentIntentId: "pi_1",
        refundedCents: 44700,
        occurredAt: OCCURRED_AT,
      },
    });
  });

  it("ignores a change that means nothing to the coaching subscription", async () => {
    // arrange
    const { coachingSubscriptionEventHandler, reconcile } = createHandler();

    // act
    const outcome = await coachingSubscriptionEventHandler.handle("evt_3", {
      ...deletion,
      standing: "healthy",
      endedAt: null,
    });

    // assert
    expect(outcome).toBe("ignored");
    expect(reconcile).not.toHaveBeenCalled();
  });

  it("settles her renewal once with her client id when the recorded change awaits the renewal start, then answers recorded", async () => {
    // arrange
    const { coachingSubscriptionEventHandler, settle } = createHandler(
      RENEWAL_START_AWAITED,
    );

    // act
    const outcome = await coachingSubscriptionEventHandler.handle(
      "evt_4",
      lift,
    );

    // assert
    expect(outcome).toBe("recorded");
    expect(settle).toHaveBeenCalledTimes(1);
    expect(settle).toHaveBeenCalledWith("client-1");
  });

  it.each<[string, ReconcileAnswer]>([
    ["a recorded change that awaits no renewal start", RECORDED],
    ["a duplicate", { status: "duplicate" }],
    ["an ignored event", { status: "ignored" }],
  ])(
    "settles nothing for %s, even when the event is a lifted cancellation",
    async (_label, answer) => {
      // arrange
      const { coachingSubscriptionEventHandler, settle } =
        createHandler(answer);

      // act
      const outcome = await coachingSubscriptionEventHandler.handle(
        "evt_5",
        lift,
      );

      // assert
      expect(outcome).toBe(answer.status);
      expect(settle).not.toHaveBeenCalled();
    },
  );

  it("settles her renewal whatever the kind of event the answer came from", async () => {
    // arrange
    const { coachingSubscriptionEventHandler, settle } = createHandler(
      RENEWAL_START_AWAITED,
    );

    // act
    await coachingSubscriptionEventHandler.handle("evt_6", deletion);

    // assert
    expect(settle).toHaveBeenCalledWith("client-1");
  });
});
