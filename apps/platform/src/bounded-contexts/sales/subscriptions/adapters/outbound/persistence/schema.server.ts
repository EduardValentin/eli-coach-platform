import { appSchema } from "~/shared/database";
import {
  COACHING_BUNDLE_IDS,
  COACHING_BUNDLE_MONTHS,
  PRICE_TIERS,
} from "~/bounded-contexts/sales/subscriptions/domain/coaching-bundle";
import {
  COACHING_STATUSES,
  REFUND_REASONS,
  START_CHOICES,
} from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type { PaymentLinkState } from "~/bounded-contexts/sales/subscriptions/domain/payment-link";
import { sql, type SQL } from "drizzle-orm";
import {
  char,
  check,
  index,
  integer,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { assessmentCallsTable } from "~/bounded-contexts/scheduling/assessment-calls/adapters/outbound/persistence/schema.server";
import { clientsTable } from "~/bounded-contexts/clients/clients/adapters/outbound/persistence/schema.server";

const PAYMENT_LINK_STATES = [
  "valid",
  "voided",
  "spent",
] as const satisfies readonly PaymentLinkState[];

export const paymentLinksTable = appSchema.table(
  "payment_links",
  {
    id: uuid("id").primaryKey(),
    assessmentCallId: uuid("assessment_call_id")
      .notNull()
      .references(() => assessmentCallsTable.id),
    tokenSha256: varchar("token_sha256", { length: 64 }).notNull(),
    state: varchar("state", { enum: PAYMENT_LINK_STATES, length: 16 })
      .notNull()
      .default("valid"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    stripeCustomerId: varchar("stripe_customer_id", { length: 255 }),
  },
  (table) => [
    uniqueIndex("payment_links_token_sha256_unique").on(table.tokenSha256),
    index("payment_links_assessment_call_id_idx").on(table.assessmentCallId),
    check(
      "payment_links_token_sha256_hex",
      sql`${table.tokenSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "payment_links_state_check",
      sql`${table.state} in (${quotedList(PAYMENT_LINK_STATES)})`,
    ),
    check(
      "payment_links_expires_after_creation",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);

export const checkoutSessionsTable = appSchema.table(
  "checkout_sessions",
  {
    id: varchar("id", { length: 255 }).primaryKey(),
    paymentLinkId: uuid("payment_link_id")
      .notNull()
      .references(() => paymentLinksTable.id),
    bundleId: varchar("bundle_id", {
      enum: COACHING_BUNDLE_IDS,
      length: 16,
    }).notNull(),
    tier: varchar("tier", { enum: PRICE_TIERS, length: 16 }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    startChoice: varchar("start_choice", {
      enum: START_CHOICES,
      length: 16,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    expiredAt: timestamp("expired_at", { withTimezone: true }),
  },
  (table) => [
    index("checkout_sessions_payment_link_id_idx").on(table.paymentLinkId),
    bundleIdCheck("checkout_sessions", table.bundleId),
    tierCheck("checkout_sessions", table.tier),
    startChoiceCheck("checkout_sessions", table.startChoice),
    positiveAmountCheck("checkout_sessions", table.amountCents),
  ],
);

export const coachingSubscriptionsTable = appSchema.table(
  "coaching_subscriptions",
  {
    id: uuid("id").primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clientsTable.id),
    assessmentCallId: uuid("assessment_call_id")
      .notNull()
      .references(() => assessmentCallsTable.id),
    bundleId: varchar("bundle_id", {
      enum: COACHING_BUNDLE_IDS,
      length: 16,
    }).notNull(),
    months: integer("months").notNull(),
    tier: varchar("tier", { enum: PRICE_TIERS, length: 16 }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    stripeCustomerId: varchar("stripe_customer_id", { length: 255 }).notNull(),
    stripeSubscriptionId: varchar("stripe_subscription_id", {
      length: 255,
    }).notNull(),
    stripePaymentIntentId: varchar("stripe_payment_intent_id", {
      length: 255,
    }),
    stripeCheckoutSessionId: varchar("stripe_checkout_session_id", {
      length: 255,
    }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull(),
    paidThrough: timestamp("paid_through", { withTimezone: true }).notNull(),
    programStartsAt: timestamp("program_starts_at", {
      withTimezone: true,
    }).notNull(),
    startChoice: varchar("start_choice", {
      enum: START_CHOICES,
      length: 16,
    }).notNull(),
    status: varchar("status", {
      enum: COACHING_STATUSES,
      length: 16,
    })
      .notNull()
      .default("not-started"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    accessEndsAt: timestamp("access_ends_at", { withTimezone: true }),
    paymentProblemSince: timestamp("payment_problem_since", {
      withTimezone: true,
    }),
    refundReason: varchar("refund_reason", {
      enum: REFUND_REASONS,
      length: 32,
    }),
    refundDueCents: integer("refund_due_cents"),
    refundDueBy: timestamp("refund_due_by", { withTimezone: true }),
    refundedCents: integer("refunded_cents"),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    dayOne: timestamp("day_one", { withTimezone: true }),
    renewalConfirmedAt: timestamp("renewal_confirmed_at", {
      withTimezone: true,
    }),
  },
  (table) => [
    uniqueIndex("coaching_subscriptions_one_open_per_client")
      .on(table.clientId)
      .where(sql`${table.status} <> 'ended'`),
    uniqueIndex("coaching_subscriptions_stripe_subscription_id_unique").on(
      table.stripeSubscriptionId,
    ),
    uniqueIndex("coaching_subscriptions_stripe_checkout_session_id_unique").on(
      table.stripeCheckoutSessionId,
    ),
    uniqueIndex("coaching_subscriptions_stripe_payment_intent_id_unique").on(
      table.stripePaymentIntentId,
    ),
    index("coaching_subscriptions_assessment_call_id_idx").on(
      table.assessmentCallId,
    ),
    bundleIdCheck("coaching_subscriptions", table.bundleId),
    tierCheck("coaching_subscriptions", table.tier),
    startChoiceCheck("coaching_subscriptions", table.startChoice),
    positiveAmountCheck("coaching_subscriptions", table.amountCents),
    check(
      "coaching_subscriptions_months_check",
      sql`${table.months} in (${sql.raw(COACHING_BUNDLE_MONTHS.join(", "))})`,
    ),
    check(
      "coaching_subscriptions_status_check",
      sql`${table.status} in (${quotedList(COACHING_STATUSES)})`,
    ),
    check(
      "coaching_subscriptions_refund_reason_check",
      sql`${table.refundReason} in (${quotedList(REFUND_REASONS)})`,
    ),
    check(
      "coaching_subscriptions_refund_complete",
      sql`(${table.refundReason} is null) = (${table.refundDueCents} is null) and (${table.refundReason} is null) = (${table.refundedCents} is null)`,
    ),
    check(
      "coaching_subscriptions_refund_amounts_not_negative",
      sql`${table.refundDueCents} >= 0 and ${table.refundedCents} >= 0`,
    ),
    check(
      "coaching_subscriptions_ending_has_access_end",
      sql`${table.status} not in ('cancelled', 'ended') or ${table.accessEndsAt} is not null`,
    ),
    check(
      "coaching_subscriptions_confirmation_has_day_one",
      sql`${table.renewalConfirmedAt} is null or ${table.dayOne} is not null`,
    ),
  ],
);

export const paymentCardsTable = appSchema.table(
  "payment_cards",
  {
    stripeCustomerId: varchar("stripe_customer_id", {
      length: 255,
    }).primaryKey(),
    paymentMethodId: varchar("payment_method_id", { length: 255 }).notNull(),
    brand: varchar("brand", { length: 32 }).notNull(),
    lastFour: char("last_four", { length: 4 }).notNull(),
    expiryMonth: integer("expiry_month").notNull(),
    expiryYear: integer("expiry_year").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      "payment_cards_last_four_digits",
      sql`${table.lastFour} ~ '^[0-9]{4}$'`,
    ),
    check(
      "payment_cards_expiry_month_check",
      sql`${table.expiryMonth} between 1 and 12`,
    ),
  ],
);

function bundleIdCheck(table: string, column: AnyPgColumn) {
  return check(
    `${table}_bundle_id_check`,
    sql`${column} in (${quotedList(COACHING_BUNDLE_IDS)})`,
  );
}

function tierCheck(table: string, column: AnyPgColumn) {
  return check(
    `${table}_tier_check`,
    sql`${column} in (${quotedList(PRICE_TIERS)})`,
  );
}

function startChoiceCheck(table: string, column: AnyPgColumn) {
  return check(
    `${table}_start_choice_check`,
    sql`${column} in (${quotedList(START_CHOICES)})`,
  );
}

function positiveAmountCheck(table: string, column: AnyPgColumn) {
  return check(`${table}_amount_cents_positive`, sql`${column} > 0`);
}

function quotedList(values: readonly string[]): SQL {
  return sql.raw(values.map((value) => `'${value}'`).join(", "));
}
