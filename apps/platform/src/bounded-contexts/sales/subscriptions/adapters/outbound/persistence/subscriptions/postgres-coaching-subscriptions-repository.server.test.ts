import type { DatabaseClient } from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import {
  CoachingSubscription,
  type CoachingSubscriptionSnapshot,
} from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { coachingSubscriptionsTable } from "~/bounded-contexts/sales/subscriptions/adapters/outbound/persistence/schema.server";

import { PostgresCoachingSubscriptionsRepository } from "./postgres-coaching-subscriptions-repository.server";

const PAID_AT = new Date("2026-09-26T10:00:00.000Z");
const CANCELLED_AT = new Date("2026-10-01T10:00:00.000Z");
const ACCESS_ENDS_AT = new Date("2026-12-26T10:00:00.000Z");
const PROBLEM_AT = new Date("2026-10-02T10:00:00.000Z");
const PAID_THROUGH = new Date("2026-12-26T10:00:00.000Z");
const RENEWED_THROUGH = new Date("2027-03-26T10:00:00.000Z");
const DAY_ONE = new Date("2026-11-10T09:15:42.123Z");
const DAY_ONE_PAID_THROUGH = new Date("2027-02-10T09:15:42.123Z");
const CONFIRMED_AT = new Date("2026-11-10T09:15:43.000Z");

const dialect = new PgDialect();

type CoachingSubscriptionRow = typeof coachingSubscriptionsTable.$inferSelect;

function subscriptionOf(
  overrides: Partial<CoachingSubscriptionSnapshot> = {},
): CoachingSubscription {
  return CoachingSubscription.reconstitute({
    id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
    clientId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
    bundleId: "3-months",
    months: 3,
    tier: "regular",
    amountCents: 44700,
    currency: "eur",
    paymentCustomerId: "cus_1",
    paymentSubscriptionId: "sub_1",
    checkoutSessionId: "cs_1",
    paidAt: PAID_AT,
    paidThrough: PAID_THROUGH,
    programStartsAt: PAID_AT,
    startChoice: "immediate",
    status: "cancelled",
    cancelledAt: CANCELLED_AT,
    accessEndsAt: ACCESS_ENDS_AT,
    paymentProblemSince: null,
    refund: null,
    dayOne: null,
    renewalConfirmedAt: null,
    ...overrides,
  });
}

describe("PostgresCoachingSubscriptionsRepository#save", () => {
  it("writes only while the stored row still holds every value the change was decided on", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const { postgresCoachingSubscriptionsRepository } = createSubscriptions(
      database.client,
    );
    const previous = subscriptionOf();

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.save({
      subscription: previous.flagPaymentProblem(PROBLEM_AT),
      previous,
    });

    // assert
    expect(outcome).toBe("saved");
    const [condition] = database.conditions;
    expect(dialect.sqlToQuery(condition as SQL).sql).toBe(
      `("app"."coaching_subscriptions"."id" = $1 and "app"."coaching_subscriptions"."status" = $2 and "app"."coaching_subscriptions"."start_choice" = $3 and "app"."coaching_subscriptions"."paid_through" = $4 and "app"."coaching_subscriptions"."program_starts_at" = $5 and "app"."coaching_subscriptions"."cancelled_at" = $6 and "app"."coaching_subscriptions"."access_ends_at" = $7 and "app"."coaching_subscriptions"."payment_problem_since" is null and "app"."coaching_subscriptions"."refunded_cents" is null and "app"."coaching_subscriptions"."day_one" is null and "app"."coaching_subscriptions"."renewal_confirmed_at" is null)`,
    );
  });

  it("writes the renewed paid-through date", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const { postgresCoachingSubscriptionsRepository } = createSubscriptions(
      database.client,
    );
    const previous = subscriptionOf({
      status: "active",
      cancelledAt: null,
      accessEndsAt: null,
    });

    // act
    await postgresCoachingSubscriptionsRepository.save({
      subscription: previous.renewalPaid({
        paidThrough: RENEWED_THROUGH,
        at: PROBLEM_AT,
      }),
      previous,
    });

    // assert
    expect(database.writes).toEqual([{ paidThrough: RENEWED_THROUGH }]);
  });

  it("writes the program start moved by an early start", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const { postgresCoachingSubscriptionsRepository } = createSubscriptions(
      database.client,
    );
    const waiting = {
      status: "not-started",
      cancelledAt: null,
      accessEndsAt: null,
    } as const;
    const previous = subscriptionOf({
      ...waiting,
      startChoice: "waiting",
      programStartsAt: new Date("2026-10-10T10:00:00.000Z"),
    });
    const subscription = subscriptionOf({
      ...waiting,
      startChoice: "immediate",
      programStartsAt: PROBLEM_AT,
    });

    // act
    await postgresCoachingSubscriptionsRepository.save({
      subscription,
      previous,
    });

    // assert
    expect(database.writes).toEqual([
      { startChoice: "immediate", programStartsAt: PROBLEM_AT },
    ]);
  });

  it("copies the saved subscription's standing onto her client in the same transaction", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const {
      postgresCoachingSubscriptionsRepository,
      standingWrittenIn,
      writeCoachingStanding,
    } = createSubscriptions(database.client);
    const previous = subscriptionOf({
      status: "active",
      cancelledAt: null,
      accessEndsAt: null,
    });
    const cancelled = subscriptionOf();

    // act
    await postgresCoachingSubscriptionsRepository.save({
      subscription: cancelled,
      previous,
    });

    // assert
    expect(standingWrittenIn).toEqual([database.transaction]);
    expect(writeCoachingStanding).toHaveBeenCalledWith({
      clientId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
      standing: expect.anything(),
    });
    expect(
      writeCoachingStanding.mock.calls[0]?.[0].standing.toSnapshot(),
    ).toEqual(cancelled.standing().toSnapshot());
  });

  it("copies the standing again when the change leaves every column as it was", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const { postgresCoachingSubscriptionsRepository, writeCoachingStanding } =
      createSubscriptions(database.client);
    const unchanged = subscriptionOf();

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.save({
      subscription: unchanged,
      previous: unchanged,
    });

    // assert
    expect(outcome).toBe("saved");
    expect(database.conditions).toEqual([]);
    expect(writeCoachingStanding).toHaveBeenCalledTimes(1);
  });

  it("copies no standing when the stored row no longer holds what the change was decided on", async () => {
    // arrange
    const database = createDatabaseUpdating({ written: [] });
    const { postgresCoachingSubscriptionsRepository, writeCoachingStanding } =
      createSubscriptions(database.client);
    const previous = subscriptionOf();

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.save({
      subscription: previous.flagPaymentProblem(PROBLEM_AT),
      previous,
    });

    // assert
    expect(outcome).toBe("stale");
    expect(writeCoachingStanding).not.toHaveBeenCalled();
  });
});

describe("PostgresCoachingSubscriptionsRepository#saveForEvent", () => {
  it("copies the reconciled subscription's standing onto her client in the transaction that records the event", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const {
      postgresCoachingSubscriptionsRepository,
      standingWrittenIn,
      writeCoachingStanding,
    } = createSubscriptions(database.client);
    const previous = subscriptionOf({
      status: "active",
      cancelledAt: null,
      accessEndsAt: null,
    });
    const cancelled = subscriptionOf();

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.saveForEvent({
      eventId: "evt_1",
      subscription: cancelled,
      previous,
    });

    // assert
    expect(outcome).toBe("recorded");
    expect(database.recordedEvents).toEqual(["evt_1"]);
    expect(standingWrittenIn).toEqual([database.transaction]);
    expect(writeCoachingStanding).toHaveBeenCalledWith({
      clientId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
      standing: expect.anything(),
    });
    expect(
      writeCoachingStanding.mock.calls[0]?.[0].standing.toSnapshot(),
    ).toEqual(cancelled.standing().toSnapshot());
  });

  it("copies no standing for an event decided on a row that has changed since", async () => {
    // arrange
    const database = createDatabaseUpdating({ written: [] });
    const { postgresCoachingSubscriptionsRepository, writeCoachingStanding } =
      createSubscriptions(database.client);
    const previous = subscriptionOf();

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.saveForEvent({
      eventId: "evt_2",
      subscription: previous.flagPaymentProblem(PROBLEM_AT),
      previous,
    });

    // assert
    expect(outcome).toBe("stale");
    expect(writeCoachingStanding).not.toHaveBeenCalled();
  });

  it("writes neither the subscription nor the standing for an event the ledger already holds", async () => {
    // arrange
    const database = createDatabaseUpdating({
      written: [{ id: "written" }],
      heldEvents: ["evt_3"],
    });
    const { postgresCoachingSubscriptionsRepository, writeCoachingStanding } =
      createSubscriptions(database.client);
    const previous = subscriptionOf();

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.saveForEvent({
      eventId: "evt_3",
      subscription: previous.flagPaymentProblem(PROBLEM_AT),
      previous,
    });

    // assert
    expect(outcome).toBe("duplicate");
    expect(database.conditions).toEqual([]);
    expect(writeCoachingStanding).not.toHaveBeenCalled();
  });
});

describe("PostgresCoachingSubscriptionsRepository day 1 and the provider's confirmation", () => {
  const waiting = {
    status: "not-started",
    startChoice: "waiting",
    cancelledAt: null,
    accessEndsAt: null,
  } as const;

  it("writes day 1 with the paid period it starts", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const { postgresCoachingSubscriptionsRepository } = createSubscriptions(
      database.client,
    );
    const previous = subscriptionOf(waiting);

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.save({
      subscription: previous.programDelivered(DAY_ONE),
      previous,
    });

    // assert
    expect(outcome).toBe("saved");
    expect(database.writes).toEqual([
      { status: "active", paidThrough: DAY_ONE_PAID_THROUGH, dayOne: DAY_ONE },
    ]);
  });

  it("writes the provider's confirmation", async () => {
    // arrange
    const database = createDatabaseUpdating();
    const { postgresCoachingSubscriptionsRepository } = createSubscriptions(
      database.client,
    );
    const previous = subscriptionOf(waiting).programDelivered(DAY_ONE);

    // act
    await postgresCoachingSubscriptionsRepository.save({
      subscription: previous.renewalConfirmed(CONFIRMED_AT),
      previous,
    });

    // assert
    expect(database.writes).toEqual([{ renewalConfirmedAt: CONFIRMED_AT }]);
  });

  it("answers stale and writes nothing when day 1 was written after the change was decided", async () => {
    // arrange
    const database = createDatabaseUpdating({ written: [] });
    const { postgresCoachingSubscriptionsRepository, writeCoachingStanding } =
      createSubscriptions(database.client);
    const previous = subscriptionOf({
      status: "cancelled",
      cancelledAt: CANCELLED_AT,
      accessEndsAt: ACCESS_ENDS_AT,
    });

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.saveForEvent({
      eventId: "evt_lifted",
      subscription: previous.liftScheduledEnd(),
      previous,
    });

    // assert
    expect(outcome).toBe("stale");
    expect(heldConditionOf(database)).toContain(
      `"app"."coaching_subscriptions"."day_one" is null`,
    );
    expect(writeCoachingStanding).not.toHaveBeenCalled();
  });

  it("answers stale and writes nothing when a confirmation was written after the change was decided", async () => {
    // arrange
    const database = createDatabaseUpdating({ written: [] });
    const { postgresCoachingSubscriptionsRepository, writeCoachingStanding } =
      createSubscriptions(database.client);
    const previous = subscriptionOf(waiting).programDelivered(DAY_ONE);

    // act
    const outcome = await postgresCoachingSubscriptionsRepository.save({
      subscription: previous.flagPaymentProblem(PROBLEM_AT),
      previous,
    });

    // assert
    expect(outcome).toBe("stale");
    expect(heldConditionOf(database)).toContain(
      `"app"."coaching_subscriptions"."day_one" = $`,
    );
    expect(heldConditionOf(database)).toContain(
      `"app"."coaching_subscriptions"."renewal_confirmed_at" is null`,
    );
    expect(writeCoachingStanding).not.toHaveBeenCalled();
  });

  it("reads back day 1 and the provider's confirmation", async () => {
    // arrange
    const database = createDatabaseReading(
      rowOf({ dayOne: DAY_ONE, renewalConfirmedAt: CONFIRMED_AT }),
    );
    const { postgresCoachingSubscriptionsRepository } =
      createSubscriptions(database);

    // act
    const subscription =
      await postgresCoachingSubscriptionsRepository.findCurrentForClient(
        "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
      );

    // assert
    expect(subscription?.dayOne).toEqual(DAY_ONE);
    expect(subscription?.renewalConfirmedAt).toEqual(CONFIRMED_AT);
  });

  it("reads a purchase back with neither", async () => {
    // arrange
    const database = createDatabaseReading(rowOf());
    const { postgresCoachingSubscriptionsRepository } =
      createSubscriptions(database);

    // act
    const subscription =
      await postgresCoachingSubscriptionsRepository.findCurrentForClient(
        "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
      );

    // assert
    expect(subscription?.dayOne).toBeNull();
    expect(subscription?.renewalConfirmedAt).toBeNull();
  });
});

function heldConditionOf(database: { conditions: unknown[] }): string {
  const [condition] = database.conditions;

  return dialect.sqlToQuery(condition as SQL).sql;
}

function rowOf(
  overrides: Partial<CoachingSubscriptionRow> = {},
): CoachingSubscriptionRow {
  return {
    id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
    clientId: "7c6c5a52-8f4f-4e5a-a2b7-5c3f6a9c1d22",
    assessmentCallId: "0b3a7f6e-6c2c-4a1e-9f47-2d0c1f6f9a01",
    bundleId: "3-months",
    months: 3,
    tier: "regular",
    amountCents: 44700,
    currency: "eur",
    stripeCustomerId: "cus_1",
    stripeSubscriptionId: "sub_1",
    stripePaymentIntentId: null,
    stripeCheckoutSessionId: "cs_1",
    paidAt: PAID_AT,
    paidThrough: PAID_THROUGH,
    programStartsAt: PAID_AT,
    startChoice: "immediate",
    status: "not-started",
    createdAt: PAID_AT,
    cancelledAt: null,
    accessEndsAt: null,
    paymentProblemSince: null,
    refundReason: null,
    refundDueCents: null,
    refundDueBy: null,
    refundedCents: null,
    refundedAt: null,
    dayOne: null,
    renewalConfirmedAt: null,
    ...overrides,
  };
}

function createDatabaseReading(row: CoachingSubscriptionRow): DatabaseClient {
  const query = {
    from: () => query,
    where: () => query,
    orderBy: () => query,
    limit: () => Promise.resolve([row]),
  };

  return { select: () => query } as unknown as DatabaseClient;
}

function createSubscriptions(database: DatabaseClient) {
  const standingWrittenIn: unknown[] = [];
  const writeCoachingStanding = vi.fn().mockImplementation(async () => {
    standingWrittenIn.push(executorOf(database));
  });
  const postgresCoachingSubscriptionsRepository =
    new PostgresCoachingSubscriptionsRepository({
      clockPort: { now: () => PROBLEM_AT },
      database,
      coachingStandingWriterPort: { record: writeCoachingStanding },
    });

  return {
    postgresCoachingSubscriptionsRepository,
    standingWrittenIn,
    writeCoachingStanding,
  };
}

function createDatabaseUpdating(
  options: { written: readonly unknown[]; heldEvents?: readonly string[] } = {
    written: [{ id: "written" }],
  },
) {
  const conditions: unknown[] = [];
  const writes: unknown[] = [];
  const recordedEvents: string[] = [];
  const transaction = {
    insert: () => ({
      values: (entry: { id: string }) => ({
        onConflictDoNothing: () => ({
          returning: () => {
            if (options.heldEvents?.includes(entry.id)) {
              return Promise.resolve([]);
            }

            recordedEvents.push(entry.id);

            return Promise.resolve([{ id: entry.id }]);
          },
        }),
      }),
    }),
    update: () => {
      const statement = {
        set: (columns: unknown) => {
          writes.push(columns);

          return statement;
        },
        where: (condition: unknown) => {
          conditions.push(condition);

          return statement;
        },
        returning: () => Promise.resolve(options.written),
      };

      return statement;
    },
  };
  const client = {
    transaction: (work: (tx: unknown) => Promise<unknown>) => work(transaction),
  } as unknown as DatabaseClient;

  return { client, conditions, writes, recordedEvents, transaction };
}
