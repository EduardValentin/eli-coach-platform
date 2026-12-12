import { createHash, randomBytes, randomUUID } from "node:crypto";

import type { VisitorGender } from "~/bounded-contexts/scheduling/public/visitor";
import {
  getCoachingBundle,
  type PriceTier,
} from "~/bounded-contexts/sales/subscriptions/domain/coaching-bundle";
import {
  CoachingSubscription,
  PurchasedSubscription,
} from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type pg from "pg";

export type ClientIdentity = {
  email: string;
  firstName: string;
  lastName: string;
  gender: VisitorGender;
  dateOfBirth: string;
};

export type PaidClientIdentity = ClientIdentity & { authSubjectId: string };

export type StartChoice = "immediate" | "waiting";

export type PaidClient = {
  clientId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  gender: VisitorGender;
  paidAt: Date;
  callStartsAt: Date;
};

export type PaymentReferences = {
  customerId: string;
  subscriptionId: string;
  paymentIntentId: string;
  checkoutSessionId: string;
};

export type PaymentSeed = {
  assessmentCallId: string;
  start: StartChoice;
  paidAt: Date;
  references: PaymentReferences;
};

export type InvitationStanding = "pending" | "expired" | "email-failed";

export type ProviderInvitation = { id: string; url: string };

export type InvitationSeed = {
  id: string;
  standing: InvitationStanding;
  provider: ProviderInvitation;
};

export type PaidClientSeed = { start: StartChoice; now: Date; dayOne?: Date };

export type InvitedClientSeed = {
  invitation: InvitationSeed;
  start?: StartChoice;
  now: Date;
};

export type InvitedClient = PaidClient & {
  invitationToken: string;
  invitationSentAt: Date;
  invitationExpiresAt: Date;
};

type ClientBinding = {
  identity: ClientIdentity;
  authSubjectId: string | null;
  payment: PaymentSeed;
  dayOne: Date | null;
};

type InvitationTimes = {
  sentAt: Date;
  expiresAt: Date;
  emailSentAt: Date | null;
  emailDeliveryFailedAt: Date | null;
};

export const SEEDED_BUNDLE = getCoachingBundle("3-months");
export const SEEDED_TIER: PriceTier = "regular";

const SEEDED_STANDING = {
  accessEndsAt: null,
  refundDue: false,
  bundleMonths: SEEDED_BUNDLE.months,
} as const;

const PRIMARY_GOAL = "build_strength";
const COUNTRY = "RO";
const TIME_ZONE = "Europe/Bucharest";
const CALL_ENDED_DAYS_AGO = 2;
const INVITATION_VALIDITY_DAYS = 30;
const PENDING_INVITATION_SENT_DAYS_AGO = 3;
const EXPIRED_INVITATION_SENT_DAYS_AGO = 40;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

const INSERT_ENDED_CALL = `
  with free_hour as (
    select least($9::timestamptz, min(starts_at) - interval '1 hour') as starts_at
    from app.coach_time_reservations
    where starts_at < $9::timestamptz + interval '1 hour'
  ),
  reservation as (
    insert into app.coach_time_reservations (starts_at, ends_at)
    select starts_at, starts_at + interval '1 hour' from free_hour
    returning id
  )
  insert into app.assessment_calls (
    id, first_name, last_name, visitor_email, date_of_birth, gender,
    primary_goal, country, starts_at, visitor_time_zone, coach_time_zone,
    booked_at, reservation_id
  )
  select $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, $9, id
  from reservation
`;
const INSERT_CLIENT = `
  insert into app.clients (
    id, assessment_call_id, first_name, last_name, email, date_of_birth,
    gender, primary_goal, country, created_at, auth_subject_id,
    booking_time_zone, coaching_status, coaching_access_ends_at,
    coaching_refund_due, coaching_bundle_months, coaching_program_starts_at,
    coaching_paid_through
  )
  values (
    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
    $18
  )
`;
const INSERT_SUBSCRIPTION = `
  insert into app.coaching_subscriptions (
    id, client_id, assessment_call_id, bundle_id, months, tier, amount_cents,
    currency, stripe_customer_id, stripe_subscription_id,
    stripe_payment_intent_id, stripe_checkout_session_id, paid_at,
    start_choice, status, access_ends_at, paid_through, program_starts_at,
    created_at, day_one, renewal_confirmed_at
  )
  values (
    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
    $18, $13, $19, $20
  )
`;
const OPEN_CLIENT_PROFILE = `
  insert into app.client_profiles (client_id, created_at, updated_at)
  values ($1, $2, $2)
`;
const OPEN_CLIENT_SETTINGS = `
  insert into app.client_settings (
    client_id, weight_unit, height_unit, updated_at
  )
  values ($1, 'kg', 'cm', $2)
`;
const INSERT_INVITATION = `
  with invitation as (
    insert into app.account_invitations (
      id, email, role, token_hash, sent_at, expires_at,
      provider_invitation_id, provider_invitation_url, email_sent_at,
      email_delivery_failed_at, created_at
    )
    values ($1, $3, 'CLIENT', $4, $5, $6, $7, $8, $9, $10, $5)
    returning id
  )
  update app.clients
  set account_invitation_id = (select id from invitation)
  where id = $2
`;

export async function insertPaidClientRecords(
  pool: pg.Pool,
  identity: PaidClientIdentity,
  { start, now, dayOne }: PaidClientSeed,
): Promise<PaidClient> {
  return inTransaction(pool, (connection) =>
    insertPaidClient(connection, {
      identity,
      authSubjectId: identity.authSubjectId,
      payment: seededPayment(start, now),
      dayOne: dayOne ?? null,
    }),
  );
}

export async function insertPaidClientRecordsWithPayment(
  pool: pg.Pool,
  identity: PaidClientIdentity,
  payment: PaymentSeed,
): Promise<PaidClient> {
  return inTransaction(pool, (connection) =>
    insertPaidClient(connection, {
      identity,
      authSubjectId: identity.authSubjectId,
      payment,
      dayOne: null,
    }),
  );
}

export async function insertInvitedClientRecords(
  pool: pg.Pool,
  identity: ClientIdentity,
  { invitation, start = "waiting", now }: InvitedClientSeed,
): Promise<InvitedClient> {
  return inTransaction(pool, async (connection) => {
    const client = await insertPaidClient(connection, {
      identity,
      authSubjectId: null,
      payment: seededPayment(start, now),
      dayOne: null,
    });
    const invitationToken = randomBytes(32).toString("base64url");
    const times = invitationTimesFor(invitation.standing, now);

    await connection.query(INSERT_INVITATION, [
      invitation.id,
      client.clientId,
      identity.email,
      sha256Hex(invitationToken),
      times.sentAt,
      times.expiresAt,
      invitation.provider.id,
      invitation.provider.url,
      times.emailSentAt,
      times.emailDeliveryFailedAt,
    ]);

    return {
      ...client,
      invitationToken,
      invitationSentAt: times.sentAt,
      invitationExpiresAt: times.expiresAt,
    };
  });
}

export async function inTransaction<Result>(
  pool: pg.Pool,
  work: (connection: pg.PoolClient) => Promise<Result>,
): Promise<Result> {
  const connection = await pool.connect();

  try {
    await connection.query("begin");
    const result = await work(connection);
    await connection.query("commit");

    return result;
  } catch (error) {
    await connection.query("rollback");
    throw error;
  } finally {
    connection.release();
  }
}

export function daysBefore(instant: Date, days: number): Date {
  return new Date(instant.getTime() - days * MILLISECONDS_PER_DAY);
}

export function daysAfter(instant: Date, days: number): Date {
  return new Date(instant.getTime() + days * MILLISECONDS_PER_DAY);
}

async function insertPaidClient(
  connection: pg.PoolClient,
  binding: ClientBinding,
): Promise<PaidClient> {
  const { identity, payment } = binding;
  const { paidAt, references } = payment;
  const callStartsAt = daysBefore(paidAt, CALL_ENDED_DAYS_AGO);
  const clientId = randomUUID();
  const period = paidPeriodOf(binding, clientId);
  await connection.query(INSERT_ENDED_CALL, [
    payment.assessmentCallId,
    identity.firstName,
    identity.lastName,
    identity.email,
    identity.dateOfBirth,
    identity.gender,
    PRIMARY_GOAL,
    COUNTRY,
    callStartsAt,
    TIME_ZONE,
  ]);
  await connection.query(INSERT_CLIENT, [
    clientId,
    payment.assessmentCallId,
    identity.firstName,
    identity.lastName,
    identity.email,
    identity.dateOfBirth,
    identity.gender,
    PRIMARY_GOAL,
    COUNTRY,
    paidAt,
    binding.authSubjectId,
    TIME_ZONE,
    period.status,
    SEEDED_STANDING.accessEndsAt,
    SEEDED_STANDING.refundDue,
    SEEDED_STANDING.bundleMonths,
    period.programStartsAt,
    period.paidThrough,
  ]);
  await connection.query(INSERT_SUBSCRIPTION, [
    period.id,
    clientId,
    payment.assessmentCallId,
    SEEDED_BUNDLE.id,
    SEEDED_BUNDLE.months,
    SEEDED_TIER,
    SEEDED_BUNDLE.totalCents(SEEDED_TIER),
    SEEDED_BUNDLE.currency,
    references.customerId,
    references.subscriptionId,
    references.paymentIntentId,
    references.checkoutSessionId,
    paidAt,
    payment.start,
    period.status,
    SEEDED_STANDING.accessEndsAt,
    period.paidThrough,
    period.programStartsAt,
    period.dayOne,
    period.renewalConfirmedAt,
  ]);
  await connection.query(OPEN_CLIENT_PROFILE, [clientId, paidAt]);
  await connection.query(OPEN_CLIENT_SETTINGS, [clientId, paidAt]);

  return {
    clientId,
    firstName: identity.firstName,
    lastName: identity.lastName,
    fullName: `${identity.firstName} ${identity.lastName}`,
    email: identity.email,
    gender: identity.gender,
    paidAt,
    callStartsAt,
  };
}

// A day 1 in the past is seeded as a publication on that day would have left
// it: no request can publish a version on an earlier day.
function paidPeriodOf(
  { identity, payment, dayOne }: ClientBinding,
  clientId: string,
) {
  const purchased = purchasedPeriodOf(identity, payment);
  const subscription = CoachingSubscription.reconstitute({
    ...purchased,
    clientId,
    cancelledAt: null,
    accessEndsAt: null,
    paymentProblemSince: null,
    refund: null,
    dayOne: null,
    renewalConfirmedAt: null,
  });
  const delivered = dayOne
    ? subscription.programDelivered(dayOne).renewalConfirmed(dayOne)
    : subscription;

  return delivered.toSnapshot();
}

function purchasedPeriodOf(identity: ClientIdentity, payment: PaymentSeed) {
  const { references } = payment;

  return PurchasedSubscription.fromCompletedCheckout({
    id: randomUUID(),
    completion: {
      checkoutSessionId: references.checkoutSessionId,
      paymentCustomerId: references.customerId,
      paymentSubscriptionId: references.subscriptionId,
      paymentIntentId: references.paymentIntentId,
      amountCents: SEEDED_BUNDLE.totalCents(SEEDED_TIER),
      currency: SEEDED_BUNDLE.currency,
      customerEmail: identity.email,
      paidAt: payment.paidAt,
      assessmentCallId: payment.assessmentCallId,
      bundleId: SEEDED_BUNDLE.id,
      tier: SEEDED_TIER,
      startChoice: payment.start,
    },
  }).toSnapshot();
}

function seededPayment(start: StartChoice, now: Date): PaymentSeed {
  const reference = randomUUID();

  return {
    assessmentCallId: randomUUID(),
    start,
    paidAt: now,
    references: {
      customerId: `cus_e2e_${reference}`,
      subscriptionId: `sub_e2e_${reference}`,
      paymentIntentId: `pi_e2e_${reference}`,
      checkoutSessionId: `cs_e2e_${reference}`,
    },
  };
}

function invitationTimesFor(
  standing: InvitationStanding,
  now: Date,
): InvitationTimes {
  if (standing === "expired") {
    const sentAt = daysBefore(now, EXPIRED_INVITATION_SENT_DAYS_AGO);

    return {
      sentAt,
      expiresAt: daysAfter(sentAt, INVITATION_VALIDITY_DAYS),
      emailSentAt: sentAt,
      emailDeliveryFailedAt: null,
    };
  }

  const sentAt = daysBefore(now, PENDING_INVITATION_SENT_DAYS_AGO);
  const expiresAt = daysAfter(sentAt, INVITATION_VALIDITY_DAYS);

  if (standing === "email-failed") {
    return {
      sentAt,
      expiresAt,
      emailSentAt: null,
      emailDeliveryFailedAt: sentAt,
    };
  }

  return {
    sentAt,
    expiresAt,
    emailSentAt: sentAt,
    emailDeliveryFailedAt: null,
  };
}

function sha256Hex(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
