import { describe, expect, it } from "vitest";

import {
  CoachingSubscription,
  START_CHOICES,
  withdrawalDeadline,
  type CoachingSubscriptionSnapshot,
  type StartChoice,
} from "./coaching-subscription";
import { RefundDue } from "./refund-due";

const PAID_AT = new Date("2026-10-02T10:00:00.000Z");
const WITHDRAWAL_DEADLINE = new Date("2026-10-16T10:00:00.000Z");
const ACCESS_END = new Date("2027-01-02T10:00:00.000Z");
const ONE_MINUTE = 60 * 1000;

const DAY_13 = new Date(WITHDRAWAL_DEADLINE.getTime() - ONE_MINUTE);
const DAY_14 = WITHDRAWAL_DEADLINE;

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

function onPath(startChoice: StartChoice): CoachingSubscription {
  return subscriptionOf({
    startChoice,
    programStartsAt: startChoice === "waiting" ? WITHDRAWAL_DEADLINE : PAID_AT,
  });
}

describe("CoachingSubscription.cancellationRule", () => {
  it.each([
    ["waiting", DAY_13, "full-refund"],
    ["waiting", DAY_14, "no-refund"],
    ["immediate", PAID_AT, "no-refund"],
    ["immediate", DAY_13, "no-refund"],
    ["immediate", DAY_14, "no-refund"],
  ] as const)(
    "on the %s path at %s offers %s",
    (startChoice, now, expected) => {
      // act
      const rule = onPath(startChoice).cancellationRule(now);

      // assert
      expect(rule).toBe(expected);
    },
  );

  it.each([
    ["cancelled", { status: "cancelled", accessEndsAt: ACCESS_END }],
    ["ended", { status: "ended", accessEndsAt: DAY_13 }],
  ] as const)("offers nothing once %s", (_label, overrides) => {
    // act
    const rule = subscriptionOf({
      ...overrides,
      cancelledAt: PAID_AT,
    }).cancellationRule(DAY_13);

    // assert
    expect(rule).toBe("none");
  });
});

describe("CoachingSubscription.cancel", () => {
  it("ends a waiting-path subscription now with the amount paid due back", () => {
    // arrange
    const subscription = onPath("waiting");

    // act
    const cancellation = subscription.cancel(DAY_13);

    // assert
    expect(cancellation).toMatchObject({
      outcome: "cancelled",
      rule: "full-refund",
      instruction: { kind: "end-now" },
    });
    expect(
      cancellation.outcome === "cancelled" &&
        cancellation.subscription.toSnapshot(),
    ).toEqual(
      snapshotOf({
        status: "ended",
        cancelledAt: DAY_13,
        accessEndsAt: DAY_13,
        refund: RefundDue.full({
          amountCents: 44700,
          cancelledAt: DAY_13,
        }).toSnapshot(),
      }),
    );
  });

  it("cancels the immediate path without a refund within the 14 days, keeping access until purchase plus the bundle months", () => {
    // act
    const cancellation = onPath("immediate").cancel(DAY_13);

    // assert
    expect(cancellation).toMatchObject({
      outcome: "cancelled",
      rule: "no-refund",
      instruction: { kind: "end-at", at: ACCESS_END },
    });
    expect(
      cancellation.outcome === "cancelled" &&
        cancellation.subscription.toSnapshot(),
    ).toEqual(
      snapshotOf({
        startChoice: "immediate",
        programStartsAt: PAID_AT,
        status: "cancelled",
        cancelledAt: DAY_13,
        accessEndsAt: ACCESS_END,
      }),
    );
  });

  it("cancels without a refund once the withdrawal right is gone, keeping access until purchase plus the bundle months", () => {
    // arrange
    const subscription = onPath("waiting");

    // act
    const cancellation = subscription.cancel(DAY_14);

    // assert
    expect(cancellation).toMatchObject({
      outcome: "cancelled",
      rule: "no-refund",
      instruction: { kind: "end-at", at: ACCESS_END },
    });
    expect(
      cancellation.outcome === "cancelled" &&
        cancellation.subscription.toSnapshot(),
    ).toEqual(
      snapshotOf({
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
      }),
    );
  });

  it("keeps access until the paid-through date a renewal extended", () => {
    // arrange
    const renewedThrough = new Date("2027-04-02T10:00:00.000Z");
    const renewed = onPath("waiting").renewalPaid({
      paidThrough: renewedThrough,
      at: new Date("2027-01-02T10:00:00.000Z"),
    });

    // act
    const cancellation = renewed.cancel(new Date("2027-02-20T10:00:00.000Z"));

    // assert
    expect(cancellation).toMatchObject({
      instruction: { kind: "end-at", at: renewedThrough },
    });
  });

  it.each([
    ["already cancelled", { status: "cancelled", accessEndsAt: ACCESS_END }],
    ["ended", { status: "ended", accessEndsAt: DAY_13 }],
  ] as const)("has nothing to cancel when %s", (_label, overrides) => {
    // act
    const cancellation = subscriptionOf({
      ...overrides,
      cancelledAt: PAID_AT,
    }).cancel(DAY_14);

    // assert
    expect(cancellation).toEqual({ outcome: "nothing-to-cancel" });
  });
});

describe("CoachingSubscription.refundOnCancellationAt", () => {
  it.each([
    ["waiting", DAY_13, 44700],
    ["immediate", DAY_13, 0],
    ["waiting", DAY_14, 0],
  ] as const)(
    "owes back on the %s path at %s what a cancellation would refund",
    (startChoice, now, expected) => {
      // act
      const refundCents = onPath(startChoice).refundOnCancellationAt(now);

      // assert
      expect(refundCents).toBe(expected);
    },
  );
});

describe("CoachingSubscription.statusAt", () => {
  it.each([
    ["not started", {}, DAY_14, "not-started"],
    [
      "cancelled before its access end",
      { status: "cancelled", accessEndsAt: ACCESS_END },
      new Date(ACCESS_END.getTime() - ONE_MINUTE),
      "cancelled",
    ],
    [
      "cancelled at its access end",
      { status: "cancelled", accessEndsAt: ACCESS_END },
      ACCESS_END,
      "ended",
    ],
    ["ended", { status: "ended", accessEndsAt: DAY_13 }, DAY_13, "ended"],
  ] as const)("reads a subscription %s as %s", (_l, overrides, now, status) => {
    // act
    const result = subscriptionOf(overrides).statusAt(now);

    // assert
    expect(result).toBe(status);
  });

  it.each([
    [{ status: "cancelled", accessEndsAt: ACCESS_END }, DAY_14, true],
    [{ status: "cancelled", accessEndsAt: ACCESS_END }, ACCESS_END, false],
    [{ status: "ended", accessEndsAt: DAY_13 }, DAY_13, false],
    [{}, DAY_14, true],
  ] as const)(
    "grants portal access to %o at %s: %s",
    (overrides, now, expected) => {
      // act
      const access = subscriptionOf(overrides).hasPortalAccessAt(now);

      // assert
      expect(access).toBe(expected);
    },
  );
});

describe("CoachingSubscription.standing", () => {
  it.each([
    [
      {},
      {
        status: "not-started",
        accessEndsAt: null,
        refundDue: false,
        bundleMonths: 3,
        programStartsAt: WITHDRAWAL_DEADLINE,
        paidThrough: ACCESS_END,
      },
    ],
    [
      { status: "active" },
      {
        status: "active",
        accessEndsAt: null,
        refundDue: false,
        bundleMonths: 3,
        programStartsAt: WITHDRAWAL_DEADLINE,
        paidThrough: ACCESS_END,
      },
    ],
    [
      { status: "cancelled", cancelledAt: DAY_14, accessEndsAt: ACCESS_END },
      {
        status: "cancelled",
        accessEndsAt: ACCESS_END,
        refundDue: false,
        bundleMonths: 3,
        programStartsAt: WITHDRAWAL_DEADLINE,
        paidThrough: ACCESS_END,
      },
    ],
    [
      {
        status: "ended",
        cancelledAt: DAY_13,
        accessEndsAt: DAY_13,
        refund: RefundDue.full({
          amountCents: 44700,
          cancelledAt: DAY_13,
        }).toSnapshot(),
      },
      {
        status: "ended",
        accessEndsAt: DAY_13,
        refundDue: true,
        bundleMonths: 3,
        programStartsAt: WITHDRAWAL_DEADLINE,
        paidThrough: ACCESS_END,
      },
    ],
    [
      {
        status: "ended",
        cancelledAt: DAY_13,
        accessEndsAt: DAY_13,
        refund: {
          ...RefundDue.full({
            amountCents: 44700,
            cancelledAt: DAY_13,
          }).toSnapshot(),
          refundedCents: 44700,
          refundedAt: DAY_14,
        },
      },
      {
        status: "ended",
        accessEndsAt: DAY_13,
        refundDue: false,
        bundleMonths: 3,
        programStartsAt: WITHDRAWAL_DEADLINE,
        paidThrough: ACCESS_END,
      },
    ],
  ] as const)("records the standing of %o as %o", (overrides, expected) => {
    // arrange
    const subscription = subscriptionOf(overrides);

    // act
    const standing = subscription.standing();

    // assert
    expect(standing.toSnapshot()).toEqual(expected);
  });

  it.each([
    [{}, false],
    [{ status: "active" }, false],
    [{ status: "cancelled", accessEndsAt: ACCESS_END }, true],
    [{ status: "ended", accessEndsAt: DAY_13 }, true],
  ] as const)(
    "reads %o as cancelled or ended from its recorded status: %s",
    (overrides, expected) => {
      // arrange
      const subscription = subscriptionOf(overrides);

      // act
      const cancelledOrEnded = subscription.standing().isCancelledOrEnded();

      // assert
      expect(cancelledOrEnded).toBe(expected);
    },
  );
});

describe("CoachingSubscription.coachingEndsAt", () => {
  it.each([
    { situation: "a subscription not started", overrides: {}, expected: null },
    {
      situation: "an active subscription",
      overrides: { status: "active" },
      expected: null,
    },
    {
      situation: "a cancelled subscription",
      overrides: {
        status: "cancelled",
        cancelledAt: DAY_14,
        accessEndsAt: ACCESS_END,
      },
      expected: ACCESS_END,
    },
    {
      situation: "an ended subscription",
      overrides: { status: "ended", cancelledAt: DAY_13, accessEndsAt: DAY_13 },
      expected: DAY_13,
    },
  ] as const)(
    "ends the coaching of $situation at $expected",
    ({ overrides, expected }) => {
      // arrange
      const subscription = subscriptionOf(overrides);

      // act
      const endsAt = subscription.coachingEndsAt();

      // assert
      expect(endsAt).toEqual(expected);
    },
  );
});

describe("CoachingSubscription.hasRefundOutstanding", () => {
  it.each([
    ["no refund", null, false],
    [
      "a refund still owed",
      {
        ...RefundDue.full({
          amountCents: 44700,
          cancelledAt: DAY_13,
        }).toSnapshot(),
      },
      true,
    ],
    [
      "a part-settled refund",
      {
        ...RefundDue.full({
          amountCents: 44700,
          cancelledAt: DAY_13,
        }).toSnapshot(),
        refundedCents: 10000,
      },
      true,
    ],
    [
      "a settled refund",
      {
        ...RefundDue.full({
          amountCents: 44700,
          cancelledAt: DAY_13,
        }).toSnapshot(),
        refundedCents: 44700,
        refundedAt: DAY_14,
      },
      false,
    ],
  ] as const)("reads %s as outstanding: %s", (_case, refund, expected) => {
    // arrange
    const subscription = subscriptionOf({ refund });

    // act
    const outstanding = subscription.hasRefundOutstanding();

    // assert
    expect(outstanding).toBe(expected);
  });
});

describe("CoachingSubscription.hasPaymentProblem", () => {
  it.each([
    [null, false],
    [DAY_13, true],
  ] as const)(
    "reads a problem flagged at %s as %s",
    (paymentProblemSince, expected) => {
      // arrange
      const subscription = subscriptionOf({ paymentProblemSince });

      // act
      const problem = subscription.hasPaymentProblem();

      // assert
      expect(problem).toBe(expected);
    },
  );
});

describe("CoachingSubscription start now", () => {
  it("offers to start now on the waiting path on day 13, until the withdrawal deadline", () => {
    // act
    const until = onPath("waiting").startNowUntil(DAY_13);

    // assert
    expect(until).toEqual(WITHDRAWAL_DEADLINE);
  });

  it.each([
    ["the waiting path at the deadline", onPath("waiting")],
    ["the immediate path", subscriptionOf({ startChoice: "immediate" })],
    [
      "a cancelled subscription",
      subscriptionOf({
        status: "cancelled",
        cancelledAt: PAID_AT,
        accessEndsAt: ACCESS_END,
      }),
    ],
    [
      "an ended subscription",
      subscriptionOf({ status: "ended", accessEndsAt: PAID_AT }),
    ],
  ])("offers no start now on %s", (_label, subscription) => {
    // act
    const until = subscription.startNowUntil(DAY_14);

    // assert
    expect(until).toBeNull();
  });

  it("turns the waiting path into the immediate one", () => {
    // act
    const decision = onPath("waiting").startNow(DAY_13);

    // assert
    expect(
      decision.outcome === "started" && decision.subscription.toSnapshot(),
    ).toEqual(
      snapshotOf({ startChoice: "immediate", programStartsAt: DAY_13 }),
    );
  });

  it("leaves only the no-refund cancellation after starting now", () => {
    // arrange
    const decision = onPath("waiting").startNow(DAY_13);

    // act
    const rule =
      decision.outcome === "started" &&
      decision.subscription.cancellationRule(DAY_13);

    // assert
    expect(rule).toBe("no-refund");
  });

  it.each([
    ["at the deadline", onPath("waiting"), DAY_14, "outside-window"],
    ["on the immediate path", onPath("immediate"), DAY_13, "outside-window"],
    [
      "once cancelled",
      subscriptionOf({
        status: "cancelled",
        cancelledAt: PAID_AT,
        accessEndsAt: ACCESS_END,
      }),
      DAY_13,
      "outside-window",
    ],
    [
      "once ended",
      subscriptionOf({ status: "ended", accessEndsAt: PAID_AT }),
      DAY_13,
      "ended",
    ],
  ] as const)("refuses to start now %s", (_l, subscription, now, reason) => {
    // act
    const decision = subscription.startNow(now);

    // assert
    expect(decision).toEqual({ outcome: "refused", reason });
  });

  it("starts the work once the window closes on the waiting path", () => {
    // act
    const workStart = onPath("waiting").programWorkStart();

    // assert
    expect(workStart).toEqual(WITHDRAWAL_DEADLINE);
  });

  it("names no later work start on the immediate path", () => {
    // act
    const workStart = onPath("immediate").programWorkStart();

    // assert
    expect(workStart).toBeNull();
  });

  it("starts the work at the program start it records on the waiting path", () => {
    // arrange
    const subscription = subscriptionOf({ programStartsAt: DAY_13 });

    // act
    const workStart = subscription.programWorkStart();

    // assert
    expect(workStart).toEqual(DAY_13);
  });

  it("names the upcoming work start on the waiting path before the window closes", () => {
    // act
    const upcoming = onPath("waiting").upcomingWorkStart(DAY_13);

    // assert
    expect(upcoming).toEqual(WITHDRAWAL_DEADLINE);
  });

  it.each([
    ["once the window closes", onPath("waiting"), DAY_14],
    ["on the immediate path", onPath("immediate"), DAY_13],
    [
      "once cancelled",
      subscriptionOf({
        status: "cancelled",
        cancelledAt: PAID_AT,
        accessEndsAt: ACCESS_END,
      }),
      DAY_13,
    ],
  ] as const)("names no upcoming work start %s", (_l, subscription, now) => {
    // act
    const upcoming = subscription.upcomingWorkStart(now);

    // assert
    expect(upcoming).toBeNull();
  });
});

describe("CoachingSubscription.recordWithdrawalRefund", () => {
  const PROVIDER_ENDED_AT = new Date(DAY_13.getTime() + ONE_MINUTE);
  const decidedRefund = RefundDue.full({
    amountCents: 44700,
    cancelledAt: DAY_13,
  });

  it("records the full refund her withdrawal decided on a subscription the provider has just ended", () => {
    // arrange
    const providerEnded = onPath("waiting").end(PROVIDER_ENDED_AT);

    // act
    const recording = providerEnded.recordWithdrawalRefund(DAY_13);

    // assert
    expect(
      recording.outcome === "recorded" && recording.subscription.toSnapshot(),
    ).toEqual(
      snapshotOf({
        status: "ended",
        cancelledAt: DAY_13,
        accessEndsAt: PROVIDER_ENDED_AT,
        refund: decidedRefund.toSnapshot(),
      }),
    );
  });

  it("refuses a subscription that has not ended", () => {
    // act
    const recording = onPath("waiting").recordWithdrawalRefund(DAY_13);

    // assert
    expect(recording).toEqual({ outcome: "refused" });
  });

  it("refuses a subscription that already records a refund", () => {
    // arrange
    const cancellation = onPath("waiting").cancel(DAY_13);
    const alreadyRefunded =
      cancellation.outcome === "cancelled"
        ? cancellation.subscription
        : onPath("waiting");

    // act
    const recording = alreadyRefunded.recordWithdrawalRefund(DAY_13);

    // assert
    expect(recording).toEqual({ outcome: "refused" });
  });
});

describe("CoachingSubscription mirror rules", () => {
  const SCHEDULED_AT = new Date("2026-10-20T10:00:00.000Z");

  it("records a cancellation scheduled in the provider with its access end", () => {
    // act
    const scheduled = onPath("waiting").scheduleEnd({
      endsAt: ACCESS_END,
      at: SCHEDULED_AT,
    });

    // assert
    expect(scheduled.toSnapshot()).toEqual(
      snapshotOf({
        status: "cancelled",
        cancelledAt: SCHEDULED_AT,
        accessEndsAt: ACCESS_END,
      }),
    );
  });

  it("keeps the cancellation instant the platform recorded when the provider echoes its schedule", () => {
    // arrange
    const cancelled = subscriptionOf({
      status: "cancelled",
      cancelledAt: DAY_14,
      accessEndsAt: ACCESS_END,
    });

    // act
    const scheduled = cancelled.scheduleEnd({
      endsAt: ACCESS_END,
      at: SCHEDULED_AT,
    });

    // assert
    expect(scheduled.toSnapshot()).toEqual(cancelled.toSnapshot());
  });

  it("puts a lifted cancellation back to not started", () => {
    // arrange
    const cancelled = subscriptionOf({
      status: "cancelled",
      cancelledAt: DAY_14,
      accessEndsAt: ACCESS_END,
    });

    // act
    const lifted = cancelled.liftScheduledEnd();

    // assert
    expect(lifted.toSnapshot()).toEqual(snapshotOf());
  });

  it("ends a subscription at the provider's end instant without a refund", () => {
    // act
    const ended = onPath("waiting").end(SCHEDULED_AT);

    // assert
    expect(ended.toSnapshot()).toEqual(
      snapshotOf({
        status: "ended",
        cancelledAt: SCHEDULED_AT,
        accessEndsAt: SCHEDULED_AT,
      }),
    );
  });

  it.each([
    [
      "schedule",
      (s: CoachingSubscription) =>
        s.scheduleEnd({ endsAt: ACCESS_END, at: SCHEDULED_AT }),
    ],
    ["lift", (s: CoachingSubscription) => s.liftScheduledEnd()],
    ["end", (s: CoachingSubscription) => s.end(SCHEDULED_AT)],
  ])("leaves an ended subscription alone on %s", (_label, apply) => {
    // arrange
    const ended = onPath("waiting").cancel(DAY_13);
    const subscription =
      ended.outcome === "cancelled" ? ended.subscription : onPath("waiting");

    // act
    const result = apply(subscription);

    // assert
    expect(result.toSnapshot()).toEqual(subscription.toSnapshot());
  });

  it("flags a payment problem from its first sighting", () => {
    // arrange
    const flagged = onPath("waiting").flagPaymentProblem(SCHEDULED_AT);

    // act
    const flaggedAgain = flagged.flagPaymentProblem(ACCESS_END);

    // assert
    expect(flaggedAgain.paymentProblemSince).toEqual(SCHEDULED_AT);
  });

  it("clears a payment problem", () => {
    // arrange
    const flagged = onPath("waiting").flagPaymentProblem(SCHEDULED_AT);

    // act
    const cleared = flagged.clearPaymentProblem();

    // assert
    expect(cleared.paymentProblemSince).toBeNull();
  });

  it("records the paid-through date of a paid renewal and clears a payment problem", () => {
    // arrange
    const renewedThrough = new Date("2027-04-02T10:00:00.000Z");
    const flagged = onPath("waiting").flagPaymentProblem(SCHEDULED_AT);

    // act
    const renewed = flagged.renewalPaid({
      paidThrough: renewedThrough,
      at: ACCESS_END,
    });

    // assert
    expect(renewed.toSnapshot()).toEqual({
      ...onPath("waiting").toSnapshot(),
      paidThrough: renewedThrough,
    });
    expect(renewed.paidThrough).toEqual(renewedThrough);
  });

  it("settles the refund it owes", () => {
    // arrange
    const cancellation = onPath("waiting").cancel(DAY_13);
    const ended =
      cancellation.outcome === "cancelled"
        ? cancellation.subscription
        : onPath("waiting");

    // act
    const settled = ended.settleRefund({
      refundedCents: 44700,
      at: SCHEDULED_AT,
    });

    // assert
    expect(settled.refund?.toSnapshot()).toMatchObject({
      refundedCents: 44700,
      refundedAt: SCHEDULED_AT,
    });
  });

  it("records a refund the coach issued when none was owed", () => {
    // act
    const settled = onPath("waiting").settleRefund({
      refundedCents: 20000,
      at: SCHEDULED_AT,
    });

    // assert
    expect(settled.refund?.toSnapshot()).toEqual(
      RefundDue.coachIssued({
        refundedCents: 20000,
        at: SCHEDULED_AT,
      }).toSnapshot(),
    );
  });
});

describe("delivering her program", () => {
  const DAY_ONE = new Date("2026-11-10T09:15:42.123Z");

  it("starts her paid period on day 1: Active, paid through a bundle length later", () => {
    // arrange
    const waiting = subscriptionOf();

    // act
    const delivered = waiting.programDelivered(DAY_ONE);

    // assert
    expect(delivered.toSnapshot()).toEqual(
      snapshotOf({
        status: "active",
        dayOne: DAY_ONE,
        paidThrough: new Date("2027-02-10T09:15:42.123Z"),
      }),
    );
  });

  it("clamps a month-end day 1 the way a purchase does", () => {
    // act
    const delivered = subscriptionOf().programDelivered(
      new Date("2026-11-30T09:15:42.123Z"),
    );

    // assert
    expect(delivered.paidThrough).toEqual(new Date("2027-02-28T09:15:42.123Z"));
  });

  it("records day 1 and nothing else for a cancelled subscription", () => {
    // arrange
    const cancelled = subscriptionOf({
      status: "cancelled",
      cancelledAt: DAY_13,
      accessEndsAt: ACCESS_END,
    });

    // act
    const delivered = cancelled.programDelivered(DAY_ONE);

    // assert
    expect(delivered.toSnapshot()).toEqual({
      ...cancelled.toSnapshot(),
      dayOne: DAY_ONE,
    });
  });

  it("returns the same subscription when day 1 is already recorded", () => {
    // arrange
    const active = subscriptionOf({ status: "active", dayOne: DAY_ONE });

    // act
    const delivered = active.programDelivered(
      new Date("2026-12-01T09:00:00.000Z"),
    );

    // assert
    expect(delivered).toBe(active);
  });

  it("returns the same subscription once it has ended", () => {
    // arrange
    const ended = subscriptionOf({
      status: "ended",
      cancelledAt: DAY_13,
      accessEndsAt: DAY_13,
    });

    // act
    const delivered = ended.programDelivered(DAY_ONE);

    // assert
    expect(delivered).toBe(ended);
  });
});

describe("the provider's confirmation", () => {
  const DAY_ONE = new Date("2026-11-10T09:15:42.123Z");
  const PAID_THROUGH = new Date("2027-02-10T09:15:42.123Z");
  const CONFIRMED_AT = new Date("2026-11-10T09:15:43.000Z");

  function deliveredSubscription(): CoachingSubscription {
    return subscriptionOf().programDelivered(DAY_ONE);
  }

  it("is awaited while she is Active with a day 1 and nothing confirmed", () => {
    // act
    const awaited = deliveredSubscription().awaitsRenewalConfirmation();

    // assert
    expect(awaited).toBe(true);
  });

  it.each([
    ["not-started", { status: "not-started", dayOne: null }],
    [
      "cancelled",
      {
        status: "cancelled",
        dayOne: DAY_ONE,
        cancelledAt: DAY_ONE,
        accessEndsAt: PAID_THROUGH,
      },
    ],
    [
      "ended",
      {
        status: "ended",
        dayOne: DAY_ONE,
        cancelledAt: DAY_ONE,
        accessEndsAt: DAY_ONE,
      },
    ],
  ] as const)("is not awaited while she is %s", (_status, overrides) => {
    // arrange
    const subscription = subscriptionOf(overrides);

    // act
    const awaited = subscription.awaitsRenewalConfirmation();

    // assert
    expect(awaited).toBe(false);
  });

  it("is no longer awaited once confirmed", () => {
    // act
    const confirmed = deliveredSubscription().renewalConfirmed(CONFIRMED_AT);

    // assert
    expect(confirmed.renewalConfirmedAt).toEqual(CONFIRMED_AT);
    expect(confirmed.awaitsRenewalConfirmation()).toBe(false);
  });

  it("is given by a paid renewal once day 1 is recorded, and keeps the first confirmation time", () => {
    // arrange
    const renewedThrough = new Date("2027-05-10T09:15:42.000Z");
    const renewed = deliveredSubscription().renewalPaid({
      paidThrough: PAID_THROUGH,
      at: CONFIRMED_AT,
    });

    // act
    const renewedAgain = renewed.renewalPaid({
      paidThrough: renewedThrough,
      at: PAID_THROUGH,
    });

    // assert
    expect(renewed.renewalConfirmedAt).toEqual(CONFIRMED_AT);
    expect(renewedAgain.renewalConfirmedAt).toEqual(CONFIRMED_AT);
    expect(renewedAgain.paidThrough).toEqual(renewedThrough);
  });

  it("is not given by a paid renewal before day 1", () => {
    // arrange
    const renewedThrough = new Date("2027-04-02T10:00:00.000Z");

    // act
    const renewed = subscriptionOf().renewalPaid({
      paidThrough: renewedThrough,
      at: CONFIRMED_AT,
    });

    // assert
    expect(renewed.renewalConfirmedAt).toBeNull();
    expect(renewed.paidThrough).toEqual(renewedThrough);
  });
});

describe("lifting a scheduled end", () => {
  const DAY_ONE = new Date("2026-11-10T09:15:42.123Z");
  const PAID_THROUGH = new Date("2027-02-10T09:15:42.123Z");
  const CANCELLED_AT = new Date("2026-12-01T10:00:00.000Z");

  it("returns her to not started when day 1 is not recorded", () => {
    // arrange
    const cancelled = subscriptionOf({
      status: "cancelled",
      cancelledAt: DAY_13,
      accessEndsAt: ACCESS_END,
    });

    // act
    const lifted = cancelled.liftScheduledEnd();

    // assert
    expect(lifted.toSnapshot()).toEqual(snapshotOf());
  });

  it("returns her to Active with her paid-through unchanged when she cancelled after day 1", () => {
    // arrange
    const cancelled = subscriptionOf({
      status: "cancelled",
      dayOne: DAY_ONE,
      paidThrough: PAID_THROUGH,
      cancelledAt: CANCELLED_AT,
      accessEndsAt: PAID_THROUGH,
    });

    // act
    const lifted = cancelled.liftScheduledEnd();

    // assert
    expect(lifted.toSnapshot()).toEqual(
      snapshotOf({
        status: "active",
        dayOne: DAY_ONE,
        paidThrough: PAID_THROUGH,
      }),
    );
  });

  it("starts her paid period from day 1 when she was cancelled on day 1", () => {
    // arrange
    const cancelledBeforeDayOne = subscriptionOf({
      status: "cancelled",
      cancelledAt: DAY_13,
      accessEndsAt: ACCESS_END,
    });
    const delivered = cancelledBeforeDayOne.programDelivered(DAY_ONE);

    // act
    const lifted = delivered.liftScheduledEnd();

    // assert
    expect(lifted.toSnapshot()).toEqual(
      snapshotOf({
        status: "active",
        dayOne: DAY_ONE,
        paidThrough: PAID_THROUGH,
      }),
    );
    expect(lifted.awaitsRenewalConfirmation()).toBe(true);
  });
});

describe("when she renews", () => {
  const DAY_ONE = new Date("2026-11-10T09:15:42.123Z");
  const NOW = new Date("2026-12-01T10:00:00.000Z");

  it("renews on her paid-through while Active", () => {
    // arrange
    const active = subscriptionOf().programDelivered(DAY_ONE);

    // act
    const renewsAt = active.renewsAt(NOW);

    // assert
    expect(renewsAt).toEqual(new Date("2027-02-10T09:15:42.123Z"));
  });

  it.each([
    ["not-started", {}],
    [
      "cancelled",
      { status: "cancelled", cancelledAt: DAY_13, accessEndsAt: ACCESS_END },
    ],
    ["ended", { status: "ended", cancelledAt: DAY_13, accessEndsAt: DAY_13 }],
  ] as const)("names no renewal while she is %s", (_status, overrides) => {
    // arrange
    const subscription = subscriptionOf(overrides);

    // act
    const renewsAt = subscription.renewsAt(NOW);

    // assert
    expect(renewsAt).toBeNull();
  });
});

describe("a cancellation whose access end has passed", () => {
  const ONE_SECOND = 1000;
  const ONE_DAY = 24 * 60 * 60 * 1000;
  const DAY_ONE = new Date("2026-11-10T09:15:42.123Z");
  const ACTIVE_PAID_THROUGH = new Date("2027-02-10T09:15:42.123Z");

  it.each([
    ["at", ACCESS_END],
    ["after", new Date(ACCESS_END.getTime() + ONE_DAY)],
  ] as const)(
    "offers to end at once without a refund when her paid-through is not ahead",
    (_label, now) => {
      // act
      const rule = subscriptionOf().cancellationRule(now);

      // assert
      expect(rule).toBe("no-refund-ends-now");
    },
  );

  it("still offers access until her paid-through one second before it", () => {
    // act
    const rule = subscriptionOf().cancellationRule(
      new Date(ACCESS_END.getTime() - ONE_SECOND),
    );

    // assert
    expect(rule).toBe("no-refund");
  });

  it("ends her coaching at once with no refund and tells the provider to end now", () => {
    // arrange
    const now = new Date(ACCESS_END.getTime() + ONE_DAY);

    // act
    const cancellation = subscriptionOf().cancel(now);

    // assert
    expect(cancellation).toMatchObject({
      outcome: "cancelled",
      rule: "no-refund-ends-now",
      instruction: { kind: "end-now" },
    });
    expect(
      cancellation.outcome === "cancelled" &&
        cancellation.subscription.toSnapshot(),
    ).toEqual(
      snapshotOf({
        status: "ended",
        cancelledAt: now,
        accessEndsAt: now,
        refund: null,
      }),
    );
  });

  it("ends an Active client's coaching at once when her paid-through has passed", () => {
    // arrange
    const active = subscriptionOf().programDelivered(DAY_ONE);
    const now = new Date(ACTIVE_PAID_THROUGH.getTime() + ONE_DAY);

    // act
    const rule = active.cancellationRule(now);
    const cancellation = active.cancel(now);

    // assert
    expect(rule).toBe("no-refund-ends-now");
    expect(cancellation).toMatchObject({
      outcome: "cancelled",
      rule: "no-refund-ends-now",
      instruction: { kind: "end-now" },
    });
    expect(
      cancellation.outcome === "cancelled" &&
        cancellation.subscription.toSnapshot(),
    ).toEqual(
      snapshotOf({
        status: "ended",
        dayOne: DAY_ONE,
        paidThrough: ACTIVE_PAID_THROUGH,
        cancelledAt: now,
        accessEndsAt: now,
        refund: null,
      }),
    );
  });

  it("keeps an Active client's access until her paid-through while it is ahead", () => {
    // arrange
    const active = subscriptionOf().programDelivered(DAY_ONE);

    // act
    const cancellation = active.cancel(
      new Date(ACTIVE_PAID_THROUGH.getTime() - ONE_SECOND),
    );

    // assert
    expect(cancellation).toMatchObject({
      outcome: "cancelled",
      rule: "no-refund",
      instruction: { kind: "end-at", at: ACTIVE_PAID_THROUGH },
    });
  });

  it("keeps the full refund for a waiting client inside her withdrawal period", () => {
    // act
    const rule = subscriptionOf().cancellationRule(DAY_13);

    // assert
    expect(rule).toBe("full-refund");
  });
});

describe("withdrawalDeadline", () => {
  it("falls 14 days after the purchase", () => {
    // act
    const deadline = withdrawalDeadline(PAID_AT);

    // assert
    expect(deadline).toEqual(WITHDRAWAL_DEADLINE);
  });
});

describe("START_CHOICES", () => {
  it("offers an immediate start or waiting out the withdrawal window", () => {
    // assert
    expect(START_CHOICES).toEqual(["immediate", "waiting"]);
  });
});
