import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import { ClientOnboardingJourney } from "~integration-test-config/client-onboarding-journey";
import {
  ANA,
  FIRST_PURCHASE,
  SubscriptionsJourney,
  STRIPE_WEBHOOKS_API,
  FIRST_CHECKOUT_REQUEST,
  SECOND_CHECKOUT_REQUEST,
} from "~integration-test-config/subscriptions-journey";
import {
  ClientsJourney,
  type ClientStanding,
} from "~integration-test-config/clients-journey";
import {
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  stripeWebhook,
  stripeWebhookFromAnotherAccount,
} from "~integration-test-config/stripe-webhook-request";
import {
  stripeCardPaymentMethodObject,
  stripeInvoiceObject,
  stripeRefundedChargeObject,
  stripeSubscriptionObject,
  SubscriptionLifecycleJourney,
} from "~integration-test-config/subscription-lifecycle-journey";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import {
  clientSessionOf,
  coachClientPage,
  TrainingProgramsJourney,
  type ClientAdmission,
} from "~integration-test-config/training-programs-journey";
import {
  STRIPE_CHECKOUT_SESSION_ID,
  STRIPE_CUSTOMER_ID,
  STRIPE_PAYMENT_METHOD_ID,
  STRIPE_SUBSCRIPTION_ID,
  paymentIntentOf,
  stripeAcceptsCustomerReadsAgain,
  stripeAcceptsSubscriptionUpdatesAgain,
  stripeCustomerPath,
  stripePaymentMethodPath,
  stripeRefusesCustomerReads,
  stripeCreatesCheckoutSessionForBundle,
  stripeRefusesSubscriptionUpdates,
  stripeRetrievesExpiredSession,
  toUnixSeconds,
} from "~integration-test-config/wire-mock/expectations/stripe-api";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const journey = new SubscriptionsJourney(rig);
const clients = new ClientsJourney(rig);
const lifecycle = new SubscriptionLifecycleJourney(rig);
const onboarding = new ClientOnboardingJourney(rig, journey);
const programs = new TrainingProgramsJourney(rig, onboarding);

const SCHEDULED_END = new Date("2027-01-21T08:00:00.000Z");
const PAID_THROUGH = new Date("2027-01-21T08:00:00.000Z");
const WITHDRAWAL_PERIOD_END = new Date("2026-11-04T08:00:00.000Z");
const RENEWED_THROUGH = new Date("2027-04-21T08:00:00.000Z");
const NOT_STARTED_ROW = {
  status: "not-started",
  startChoice: "immediate",
  cancelledAt: null,
  accessEndsAt: null,
  paymentProblemSince: null,
  refundReason: null,
  refundDueCents: null,
  refundDueBy: null,
  refundedCents: null,
  refundedAt: null,
};

const PURCHASED_STANDING: ClientStanding = {
  bookingTimeZone: "Europe/London",
  coachingAccessEndsAt: null,
  coachingBundleMonths: 3,
  coachingRefundDue: false,
  coachingStatus: "not-started",
};

const COMPLETED_EVENT_ID = "evt_integration_completed";
const CHECKOUT_CARD = {
  paymentMethodId: STRIPE_PAYMENT_METHOD_ID,
  brand: "visa",
  lastFour: "4242",
  expiryMonth: 12,
  expiryYear: 2034,
};
const MASTERCARD = {
  id: "pm_integration_mastercard",
  card: { brand: "mastercard", last4: "4444", exp_month: 3, exp_year: 2031 },
};
const MASTERCARD_ROW = {
  paymentMethodId: "pm_integration_mastercard",
  brand: "mastercard",
  lastFour: "4444",
  expiryMonth: 3,
  expiryYear: 2031,
};
const REPLACEMENT_SESSION_ID = "cs_test_integrationreplacement";
const ANAS_ADMISSION: ClientAdmission = {
  visitor: ANA,
  purchase: FIRST_PURCHASE,
};
const DAY_ONE = new Date("2026-11-02T10:15:30.250Z");
const PAID_THROUGH_FROM_DAY_ONE = new Date("2027-02-02T10:15:30.250Z");
const PAID_THROUGH_FROM_DAY_ONE_IN_WHOLE_SECONDS = new Date(
  "2027-02-02T10:15:30.000Z",
);
const FIRST_RENEWAL_THROUGH = new Date("2027-05-02T10:15:30.000Z");
const RENEWAL_AMOUNT_CENTS = 42900;

type ClientRow = {
  assessmentCallId: string;
  country: string;
  dateOfBirth: string;
  email: string;
  firstName: string;
  gender: string;
  lastName: string;
  phone: string | null;
  primaryGoal: string;
};

type CoachingSubscriptionRow = {
  amountCents: number;
  assessmentCallId: string;
  bundleId: string;
  currency: string;
  months: number;
  paidAt: Date;
  startChoice: string;
  status: string;
  stripeCheckoutSessionId: string;
  stripeCustomerId: string;
  stripePaymentIntentId: string | null;
  stripeSubscriptionId: string;
  tier: string;
};

type PurchaseCounts = {
  clients: number;
  paymentEvents: number;
  subscriptions: number;
};

const NOTHING_PURCHASED: PurchaseCounts = {
  clients: 0,
  paymentEvents: 0,
  subscriptions: 0,
};

describe("stripe webhooks integration", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOff();
    await rig.provisionCoach();
  });

  afterEach(async () => {
    rig.releaseClock();
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  it("creates the client and her coaching subscription from a completed checkout", async () => {
    // arrange
    const { callId } = await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });

    // act
    const response = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await readClients()).toEqual([
      {
        assessmentCallId: callId,
        country: "RO",
        dateOfBirth: "1994-03-14",
        email: ANA.email,
        firstName: ANA.firstName,
        gender: "female",
        lastName: ANA.lastName,
        phone: "+40712345678",
        primaryGoal: "build_strength",
      },
    ]);
    expect(await clients.standingOf(ANA.email)).toEqual(PURCHASED_STANDING);
    expect(await readSubscriptions()).toEqual([
      {
        amountCents: 42900,
        assessmentCallId: callId,
        bundleId: "3-months",
        currency: "eur",
        months: 3,
        paidAt: rig.now(),
        startChoice: "immediate",
        status: "not-started",
        stripeCheckoutSessionId: STRIPE_CHECKOUT_SESSION_ID,
        stripeCustomerId: STRIPE_CUSTOMER_ID,
        stripePaymentIntentId: paymentIntentOf(STRIPE_CHECKOUT_SESSION_ID),
        stripeSubscriptionId: STRIPE_SUBSCRIPTION_ID,
        tier: "regular",
      },
    ]);
    expect(await lifecycle.subscriptionPeriod()).toEqual([
      { paidThrough: PAID_THROUGH, programStartsAt: rig.now() },
    ]);
    expect(await readPaymentLinkStates(callId)).toEqual(["spent"]);
    expect(await readPaymentEventIds()).toEqual([COMPLETED_EVENT_ID]);
  });

  it("creates the client and her subscription from a paid checkout whose payment intent Stripe does not name, recording none", async () => {
    // arrange
    const { callId } = await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });

    // act
    const response = await journey.deliverCheckoutCompleted(
      { ...session, invoice: null },
      COMPLETED_EVENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await readSubscriptions()).toEqual([
      expect.objectContaining({
        assessmentCallId: callId,
        stripePaymentIntentId: null,
        stripeSubscriptionId: STRIPE_SUBSCRIPTION_ID,
      }),
    ]);
    expect(await readPaymentLinkStates(callId)).toEqual(["spent"]);
  });

  it("changes nothing when the same event is delivered again", async () => {
    // arrange
    await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });
    await journey.deliverCheckoutCompleted(session, COMPLETED_EVENT_ID);

    // act
    const response = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await countPurchases()).toEqual({
      clients: 1,
      paymentEvents: 1,
      subscriptions: 1,
    });
  });

  it("refuses an event signed by another account and stores nothing", async () => {
    // arrange
    const { callId } = await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });

    // act
    const response = await suite.request(
      stripeWebhookFromAnotherAccount({
        event: {
          data: { object: session },
          id: COMPLETED_EVENT_ID,
          type: "checkout.session.completed",
        },
        signedAt: rig.now(),
        url: suite.url(STRIPE_WEBHOOKS_API),
      }),
    );

    // assert
    expect(response.status).toBe(400);
    expect(await countPurchases()).toEqual(NOTHING_PURCHASED);
    expect(await readPaymentLinkStates(callId)).toEqual(["valid"]);
  });

  it("acknowledges an event it does not handle and stores nothing", async () => {
    // arrange
    const { callId } = await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });

    // act
    const response = await suite.request(
      stripeWebhook({
        event: {
          data: { object: { ...session, status: "expired" } },
          id: "evt_integration_expired",
          type: "checkout.session.expired",
        },
        signedAt: rig.now(),
        url: suite.url(STRIPE_WEBHOOKS_API),
      }),
    );

    // assert
    expect(response.status).toBe(200);
    expect(await countPurchases()).toEqual(NOTHING_PURCHASED);
    expect(await readPaymentLinkStates(callId)).toEqual(["valid"]);
  });

  it("acknowledges a paid session whose purpose no handler serves and stores nothing", async () => {
    // arrange
    const { callId } = await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });

    // act
    const response = await journey.deliverCheckoutCompleted(
      { ...session, metadata: { ...session.metadata, purpose: "gift-card" } },
      COMPLETED_EVENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await countPurchases()).toEqual(NOTHING_PURCHASED);
    expect(await readPaymentLinkStates(callId)).toEqual(["valid"]);
  });

  it("records nothing new when a second session for an already paid call completes", async () => {
    // arrange
    const { token } = await openCheckout();
    await suite.wireMock.stub(
      stripeCreatesCheckoutSessionForBundle("6-months", REPLACEMENT_SESSION_ID),
    );
    await suite.wireMock.stub(
      stripeRetrievesExpiredSession(STRIPE_CHECKOUT_SESSION_ID),
    );
    await journey.startCheckout({
      bundleId: "6-months",
      startChoice: "waiting",
      token,
    });
    await journey.deliverCheckoutCompleted(
      await journey.completionOfCheckoutRequest({
        requestIndex: SECOND_CHECKOUT_REQUEST,
        sessionId: REPLACEMENT_SESSION_ID,
      }),
      COMPLETED_EVENT_ID,
    );

    // act
    const response = await journey.deliverCheckoutCompleted(
      await journey.completionOfCheckoutRequest({
        requestIndex: FIRST_CHECKOUT_REQUEST,
        sessionId: STRIPE_CHECKOUT_SESSION_ID,
      }),
      "evt_integration_raced",
    );

    // assert
    const subscriptions = await readSubscriptions();

    expect(response.status).toBe(200);
    expect(await countPurchases()).toEqual({
      clients: 1,
      paymentEvents: 1,
      subscriptions: 1,
    });
    expect(subscriptions.map((row) => row.stripeCheckoutSessionId)).toEqual([
      REPLACEMENT_SESSION_ID,
    ]);
  });

  it("records a completed checkout while the site is in waiting-list mode", async () => {
    // arrange
    await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });
    await rig.switchWaitlistModeOn();

    // act
    const response = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );

    // assert
    expect(response.status).toBe(200);
    expect(await countPurchases()).toEqual({
      clients: 1,
      paymentEvents: 1,
      subscriptions: 1,
    });
  });

  it("holds the renewal of a waiting purchase with no end date", async () => {
    // arrange
    await openCheckout("waiting");
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });

    // act
    const response = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );

    // assert
    const updates = await lifecycle.providerSubscriptionRequests("POST");

    expect(response.status).toBe(200);
    expect(updates).toHaveLength(1);
    expect(updates[0]?.get("pause_collection[behavior]")).toBe("void");
    expect(updates[0]?.has("pause_collection[resumes_at]")).toBe(false);
    expect(await lifecycle.subscriptionPeriod()).toEqual([
      { paidThrough: PAID_THROUGH, programStartsAt: WITHDRAWAL_PERIOD_END },
    ]);
  });

  it("holds the renewal of an immediate purchase with no end date", async () => {
    // arrange
    await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });

    // act
    const response = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );

    // assert
    const updates = await lifecycle.providerSubscriptionRequests("POST");

    expect(response.status).toBe(200);
    expect(updates).toHaveLength(1);
    expect(updates[0]?.get("pause_collection[behavior]")).toBe("void");
    expect(updates[0]?.has("pause_collection[resumes_at]")).toBe(false);
  });

  it("answers 500 when the hold fails, with the client already created and invited, then holds it on redelivery", async () => {
    // arrange
    await openCheckout("waiting");
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });
    await suite.wireMock.stub(stripeRefusesSubscriptionUpdates());

    // act
    const failed = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );
    const invitationsAfterFailure = await countInvitations();
    await suite.wireMock.stub(stripeAcceptsSubscriptionUpdatesAgain());
    const redelivered = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );

    // assert
    expect(failed.status).toBe(500);
    expect(invitationsAfterFailure).toBe(1);
    expect(redelivered.status).toBe(200);
    expect(await countPurchases()).toEqual({
      clients: 1,
      paymentEvents: 1,
      subscriptions: 1,
    });
    expect(await countInvitations()).toBe(1);
    expect(await lifecycle.providerSubscriptionRequests("POST")).toHaveLength(
      2,
    );
  });

  it("mirrors the card on file of her customer when her checkout completes", async () => {
    // arrange
    await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });

    // act
    const response = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );

    // assert
    const customerReads = await suite.wireMock.recordedRequests(
      stripeCustomerPath(STRIPE_CUSTOMER_ID),
    );
    const paymentMethodReads = await suite.wireMock.recordedRequests(
      stripePaymentMethodPath(STRIPE_PAYMENT_METHOD_ID),
    );

    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows()).toEqual([CHECKOUT_CARD]);
    expect(customerReads.map((request) => request.method)).toEqual(["GET"]);
    expect(customerReads[0]?.url).toContain("expand");
    expect(paymentMethodReads.map((request) => request.method)).toEqual([
      "GET",
    ]);
  });

  it("answers 500 when the card on file cannot be read, with the purchase intact, then mirrors it on redelivery", async () => {
    // arrange
    await openCheckout();
    const session = await journey.completionOfCheckoutRequest({
      requestIndex: FIRST_CHECKOUT_REQUEST,
      sessionId: STRIPE_CHECKOUT_SESSION_ID,
    });
    await suite.wireMock.stub(stripeRefusesCustomerReads());

    // act
    const failed = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );
    const purchasesAfterFailure = await countPurchases();
    const cardsAfterFailure = await lifecycle.paymentCardRows();
    await suite.wireMock.stub(stripeAcceptsCustomerReadsAgain());
    const redelivered = await journey.deliverCheckoutCompleted(
      session,
      COMPLETED_EVENT_ID,
    );

    // assert
    expect(failed.status).toBe(500);
    expect(purchasesAfterFailure).toEqual({
      clients: 1,
      paymentEvents: 1,
      subscriptions: 1,
    });
    expect(cardsAfterFailure).toEqual([]);
    expect(redelivered.status).toBe(200);
    expect(await countPurchases()).toEqual(purchasesAfterFailure);
    expect(await lifecycle.paymentCardRows()).toEqual([CHECKOUT_CARD]);
  });

  it("makes a card attached to her customer the card on file", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_card_attached",
      type: "payment_method.attached",
      object: stripeCardPaymentMethodObject(MASTERCARD),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows()).toEqual([MASTERCARD_ROW]);
    expect(await lifecycle.recordedEventIds()).toContain(
      "evt_integration_card_attached",
    );
  });

  it("takes the new expiry of a card the provider updated", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_card_updated",
      type: "payment_method.automatically_updated",
      object: stripeCardPaymentMethodObject({
        card: { brand: "visa", last4: "4242", exp_month: 9, exp_year: 2038 },
      }),
      previousAttributes: {
        card: { exp_month: 12, exp_year: 2034 },
      },
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows()).toEqual([
      { ...CHECKOUT_CARD, expiryMonth: 9, expiryYear: 2038 },
    ]);
  });

  it("leaves the card on file alone when the provider updated another payment method", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_other_card_updated",
      type: "payment_method.automatically_updated",
      object: stripeCardPaymentMethodObject({
        ...MASTERCARD,
        card: { ...MASTERCARD.card, exp_year: 2036 },
      }),
      previousAttributes: {
        card: { exp_month: 3, exp_year: 2031 },
      },
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows()).toEqual([CHECKOUT_CARD]);
  });

  it("clears the card on file when that card is detached", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_card_detached",
      type: "payment_method.detached",
      object: stripeCardPaymentMethodObject({ customer: null }),
      previousAttributes: { customer: STRIPE_CUSTOMER_ID },
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows()).toEqual([]);
  });

  it("keeps the newer card when the earlier card's detach arrives after it", async () => {
    // arrange
    await journey.payForCall();
    await lifecycle.deliverEvent({
      id: "evt_integration_card_attached",
      type: "payment_method.attached",
      object: stripeCardPaymentMethodObject(MASTERCARD),
    });

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_card_detached",
      type: "payment_method.detached",
      object: stripeCardPaymentMethodObject({ customer: null }),
      previousAttributes: { customer: STRIPE_CUSTOMER_ID },
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows()).toEqual([MASTERCARD_ROW]);
  });

  it("changes nothing when a card event is delivered again", async () => {
    // arrange
    await journey.payForCall();
    const attached = {
      id: "evt_integration_card_attached",
      type: "payment_method.attached",
      object: stripeCardPaymentMethodObject(MASTERCARD),
    };
    await lifecycle.deliverEvent(attached);
    await lifecycle.deliverEvent({
      id: "evt_integration_card_updated",
      type: "payment_method.automatically_updated",
      object: stripeCardPaymentMethodObject({
        ...MASTERCARD,
        card: { ...MASTERCARD.card, exp_year: 2036 },
      }),
    });

    // act
    const response = await lifecycle.deliverEvent(attached);

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows()).toEqual([
      { ...MASTERCARD_ROW, expiryYear: 2036 },
    ]);
    expect(
      (await lifecycle.recordedEventIds()).filter((id) => id === attached.id),
    ).toHaveLength(1);
  });

  it("acknowledges a card of a customer it does not know and records nothing", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_card_unknown",
      type: "payment_method.attached",
      object: stripeCardPaymentMethodObject({
        ...MASTERCARD,
        customer: "cus_integration_unknown",
      }),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows("cus_integration_unknown")).toEqual(
      [],
    );
    expect(await lifecycle.paymentCardRows()).toEqual([CHECKOUT_CARD]);
    expect(await lifecycle.recordedEventIds()).not.toContain(
      "evt_integration_card_unknown",
    );
  });

  it("acknowledges a payment method that is not a card and records nothing", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_debit_attached",
      type: "payment_method.attached",
      object: stripeCardPaymentMethodObject({
        id: "pm_integration_debit",
        type: "sepa_debit",
        card: null,
      }),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.paymentCardRows()).toEqual([CHECKOUT_CARD]);
    expect(await lifecycle.recordedEventIds()).not.toContain(
      "evt_integration_debit_attached",
    );
  });

  it("records a cancellation scheduled in Stripe with the access end it set", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_scheduled",
      type: "customer.subscription.updated",
      object: stripeSubscriptionObject({
        cancel_at: toUnixSeconds(SCHEDULED_END),
      }),
      previousAttributes: { cancel_at: null },
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.subscriptionRow()).toEqual({
      ...NOT_STARTED_ROW,
      status: "cancelled",
      cancelledAt: rig.now(),
      accessEndsAt: SCHEDULED_END,
    });
    expect(await clients.standingOf(ANA.email)).toEqual({
      ...PURCHASED_STANDING,
      coachingStatus: "cancelled",
      coachingAccessEndsAt: SCHEDULED_END,
    });
  });

  it("puts a cancellation lifted in Stripe back to not started", async () => {
    // arrange
    await journey.payForCall();
    await lifecycle.deliverEvent({
      id: "evt_integration_scheduled",
      type: "customer.subscription.updated",
      object: stripeSubscriptionObject({
        cancel_at: toUnixSeconds(SCHEDULED_END),
      }),
      previousAttributes: { cancel_at: null },
    });

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_lifted",
      type: "customer.subscription.updated",
      object: stripeSubscriptionObject(),
      previousAttributes: { cancel_at: toUnixSeconds(SCHEDULED_END) },
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.subscriptionRow()).toEqual(NOT_STARTED_ROW);
    expect(await clients.standingOf(ANA.email)).toEqual(PURCHASED_STANDING);
    const [hold, ...others] =
      await lifecycle.providerSubscriptionRequests("POST");
    expect(others).toEqual([]);
    expect(hold?.get("pause_collection[behavior]")).toBe("void");
  });

  it("ends the subscription Stripe deleted at its end instant without a refund due", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_deleted",
      type: "customer.subscription.deleted",
      object: stripeSubscriptionObject({
        status: "canceled",
        ended_at: toUnixSeconds(rig.now()),
      }),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.subscriptionRow()).toEqual({
      ...NOT_STARTED_ROW,
      status: "ended",
      cancelledAt: rig.now(),
      accessEndsAt: rig.now(),
    });
    expect(await clients.standingOf(ANA.email)).toEqual({
      ...PURCHASED_STANDING,
      coachingStatus: "ended",
      coachingAccessEndsAt: rig.now(),
    });
  });

  it("flags a payment problem from a failed invoice and clears it once a renewal is paid", async () => {
    // arrange
    await journey.payForCall();

    // act
    await lifecycle.deliverEvent({
      id: "evt_integration_failed",
      type: "invoice.payment_failed",
      object: stripeInvoiceObject("subscription_cycle"),
    });
    const flagged = await lifecycle.subscriptionRow();
    await lifecycle.deliverEvent({
      id: "evt_integration_renewed",
      type: "invoice.paid",
      object: stripeInvoiceObject("subscription_cycle"),
    });

    // assert
    expect(flagged.paymentProblemSince).toEqual(rig.now());
    expect(await lifecycle.subscriptionRow()).toEqual(NOT_STARTED_ROW);
  });

  it("records a paid renewal as paid through the end of the period its invoice pays for", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_renewed",
      type: "invoice.paid",
      object: stripeInvoiceObject("subscription_cycle", {
        periodEnd: RENEWED_THROUGH,
      }),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.subscriptionPeriod()).toEqual([
      { paidThrough: RENEWED_THROUGH, programStartsAt: rig.now() },
    ]);
    expect(await clients.standingOf(ANA.email)).toEqual(PURCHASED_STANDING);
  });

  it("records a refund the coach issued in Stripe as refunded with nothing owed", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_refunded",
      type: "charge.refunded",
      object: stripeRefundedChargeObject(20000),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.subscriptionRow()).toEqual({
      ...NOT_STARTED_ROW,
      refundReason: "coach-issued",
      refundDueCents: 0,
      refundedCents: 20000,
      refundedAt: rig.now(),
    });
    expect(await clients.standingOf(ANA.email)).toEqual(PURCHASED_STANDING);
  });

  it("changes nothing when a subscription event is delivered again", async () => {
    // arrange
    await journey.payForCall();
    const failedPayment = {
      id: "evt_integration_failed",
      type: "invoice.payment_failed",
      object: stripeInvoiceObject("subscription_cycle"),
    };
    await lifecycle.deliverEvent(failedPayment);
    const recorded = await lifecycle.subscriptionRow();
    await rig.holdClock(new Date(rig.now().getTime() + 60_000));

    // act
    const response = await lifecycle.deliverEvent(failedPayment);

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.subscriptionRow()).toEqual(recorded);
    expect(
      (await lifecycle.recordedEventIds()).filter(
        (id) => id === failedPayment.id,
      ),
    ).toHaveLength(1);
  });

  it("acknowledges an event for a subscription it does not know and records nothing", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_unknown",
      type: "customer.subscription.deleted",
      object: stripeSubscriptionObject({
        id: "sub_integration_unknown",
        status: "canceled",
        ended_at: toUnixSeconds(rig.now()),
      }),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.subscriptionRow()).toEqual(NOT_STARTED_ROW);
    expect(await lifecycle.recordedEventIds()).not.toContain(
      "evt_integration_unknown",
    );
  });

  it("leaves the purchase invoice to the completed checkout", async () => {
    // arrange
    await journey.payForCall();

    // act
    const response = await lifecycle.deliverEvent({
      id: "evt_integration_purchase_invoice",
      type: "invoice.paid",
      object: stripeInvoiceObject("subscription_create"),
    });

    // assert
    expect(response.status).toBe(200);
    expect(await lifecycle.recordedEventIds()).not.toContain(
      "evt_integration_purchase_invoice",
    );
  });

  describe("once her paid period has started", () => {
    it("changes nothing when Stripe reports her subscription trialing", async () => {
      // arrange
      await programs.publishedClient(ANAS_ADMISSION);
      const paidPeriod = await lifecycle.paidPeriod();
      const subscription = await lifecycle.subscriptionRow();

      // act
      const response = await lifecycle.deliverEvent({
        id: "evt_integration_trialing",
        type: "customer.subscription.updated",
        object: stripeSubscriptionObject({ status: "trialing" }),
        previousAttributes: { status: "active" },
      });

      // assert
      expect(response.status).toBe(200);
      expect(await lifecycle.paidPeriod()).toEqual(paidPeriod);
      expect(await lifecycle.subscriptionRow()).toEqual(subscription);
    });

    it("changes nothing for a paid invoice of zero amount", async () => {
      // arrange
      await publishedOn(DAY_ONE);
      const paidPeriod = await lifecycle.paidPeriod();

      // act
      const response = await lifecycle.deliverEvent({
        id: "evt_integration_trial_invoice",
        type: "invoice.paid",
        object: stripeInvoiceObject("subscription_update", {
          periodEnd: PAID_THROUGH_FROM_DAY_ONE_IN_WHOLE_SECONDS,
          amountPaidCents: 0,
        }),
      });

      // assert
      expect(response.status).toBe(200);
      expect(paidPeriod.paidThrough).toEqual(PAID_THROUGH_FROM_DAY_ONE);
      expect(await lifecycle.paidPeriod()).toEqual(paidPeriod);
    });

    it("acknowledges the trial-ending notice and stores nothing", async () => {
      // arrange
      await programs.publishedClient(ANAS_ADMISSION);
      const paidPeriod = await lifecycle.paidPeriod();
      const subscription = await lifecycle.subscriptionRow();

      // act
      const response = await lifecycle.deliverEvent({
        id: "evt_integration_trial_will_end",
        type: "customer.subscription.trial_will_end",
        object: stripeSubscriptionObject({ status: "trialing" }),
      });

      // assert
      expect(response.status).toBe(200);
      expect(await lifecycle.recordedEventIds()).not.toContain(
        "evt_integration_trial_will_end",
      );
      expect(await lifecycle.paidPeriod()).toEqual(paidPeriod);
      expect(await lifecycle.subscriptionRow()).toEqual(subscription);
    });

    it("changes nothing when her trial ends and Stripe reports her active again", async () => {
      // arrange
      await programs.publishedClient(ANAS_ADMISSION);
      const paidPeriod = await lifecycle.paidPeriod();
      const subscription = await lifecycle.subscriptionRow();

      // act
      const response = await lifecycle.deliverEvent({
        id: "evt_integration_trial_ended",
        type: "customer.subscription.updated",
        object: stripeSubscriptionObject({ status: "active" }),
        previousAttributes: { status: "trialing" },
      });

      // assert
      expect(response.status).toBe(200);
      expect(await lifecycle.subscriptionRow()).toEqual({
        ...subscription,
        paymentProblemSince: null,
      });
      expect(await lifecycle.paidPeriod()).toEqual(paidPeriod);
    });

    it("moves her paid-through by one bundle length when her first renewal is paid, and holds nothing", async () => {
      // arrange
      await publishedOn(DAY_ONE);
      const providerRequests =
        await lifecycle.providerSubscriptionRequests("POST");

      // act
      const response = await lifecycle.deliverEvent({
        id: "evt_integration_first_renewal",
        type: "invoice.paid",
        object: stripeInvoiceObject("subscription_cycle", {
          periodEnd: FIRST_RENEWAL_THROUGH,
          amountPaidCents: RENEWAL_AMOUNT_CENTS,
        }),
      });

      // assert
      expect(response.status).toBe(200);
      expect(await lifecycle.paidPeriod()).toEqual(
        expect.objectContaining({
          status: "active",
          paidThrough: FIRST_RENEWAL_THROUGH,
        }),
      );
      expect(await lifecycle.providerSubscriptionRequests("POST")).toEqual(
        providerRequests,
      );
    });

    it("counts a paid renewal as the provider's confirmation", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await rig.holdClock(DAY_ONE);
      await suite.wireMock.stub(stripeRefusesSubscriptionUpdates());
      await expectPublished(programs.publishStoredDraft(clientId));
      const unconfirmed = await lifecycle.paidPeriod();

      // act
      const response = await lifecycle.deliverEvent({
        id: "evt_integration_confirming_renewal",
        type: "invoice.paid",
        object: stripeInvoiceObject("subscription_cycle", {
          periodEnd: FIRST_RENEWAL_THROUGH,
          amountPaidCents: RENEWAL_AMOUNT_CENTS,
        }),
      });

      // assert
      expect(response.status).toBe(200);
      expect(unconfirmed.renewalConfirmedAt).toBeNull();
      expect(await lifecycle.paidPeriod()).toEqual({
        status: "active",
        dayOne: DAY_ONE,
        paidThrough: FIRST_RENEWAL_THROUGH,
        renewalConfirmedAt: expect.any(Date),
      });
    });

    it("makes a client who cancelled before day 1 Active when Stripe lifts her cancellation, renewing a bundle length after day 1", async () => {
      // arrange
      const clientId =
        await programs.clientWithPublishableDraft(ANAS_ADMISSION);
      await scheduleEndInStripe();
      await rig.holdClock(DAY_ONE);
      await expectPublished(programs.publishStoredDraft(clientId));
      const requestsBefore =
        await lifecycle.providerSubscriptionRequests("POST");

      // act
      const response = await liftEndInStripe();

      // assert
      expect(response.status).toBe(200);
      expect(await lifecycle.paidPeriod()).toEqual({
        status: "active",
        dayOne: DAY_ONE,
        paidThrough: PAID_THROUGH_FROM_DAY_ONE,
        renewalConfirmedAt: expect.any(Date),
      });
      expect(await lifecycle.subscriptionRow()).toEqual(
        expect.objectContaining({ cancelledAt: null, accessEndsAt: null }),
      );
      const [renewalStart, ...others] = (
        await lifecycle.providerSubscriptionRequests("POST")
      ).slice(requestsBefore.length);
      expect(others).toEqual([]);
      expect(renewalStart?.get("pause_collection")).toBe("");
      expect(renewalStart?.get("trial_end")).toBe(
        String(toUnixSeconds(PAID_THROUGH_FROM_DAY_ONE)),
      );
      const coachPage = textNodesOf(
        await visibleDocument(
          await rig.requestAs(COACH_SESSION, coachClientPage(clientId)),
        ),
      );
      expect(coachPage[coachPage.indexOf("Renews on") + 1]).toBe("2 February");
      const settings = textNodesOf(
        await visibleDocument(
          await rig.requestAs(clientSessionOf(ANA), "/client/settings"),
        ),
      );
      expect(settings).toContain(
        "Active until 2 February · renews then unless you cancel first.",
      );
    });

    it("returns a client who cancelled after day 1 to Active with her paid-through unchanged and tells the provider nothing more", async () => {
      // arrange
      await programs.publishedClient(ANAS_ADMISSION);
      await scheduleEndInStripe();
      const paidPeriod = await lifecycle.paidPeriod();
      const requestsBefore =
        await lifecycle.providerSubscriptionRequests("POST");

      // act
      const response = await liftEndInStripe();

      // assert
      expect(response.status).toBe(200);
      expect(await lifecycle.paidPeriod()).toEqual({
        ...paidPeriod,
        status: "active",
      });
      expect(await lifecycle.subscriptionRow()).toEqual(
        expect.objectContaining({ cancelledAt: null, accessEndsAt: null }),
      );
      expect(await lifecycle.providerSubscriptionRequests("POST")).toEqual(
        requestsBefore,
      );
    });
  });
});

async function publishedOn(dayOne: Date): Promise<void> {
  const clientId = await programs.clientWithPublishableDraft(ANAS_ADMISSION);
  await rig.holdClock(dayOne);
  await expectPublished(programs.publishStoredDraft(clientId));
}

async function expectPublished(publishing: Promise<Response>): Promise<void> {
  const response = await publishing;

  if (response.status !== 200) {
    throw new Error(
      `Publishing her version 1 answered ${response.status}: ${await response.text()}`,
    );
  }
}

async function scheduleEndInStripe(): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_integration_scheduled",
    type: "customer.subscription.updated",
    object: stripeSubscriptionObject({
      cancel_at: toUnixSeconds(SCHEDULED_END),
    }),
    previousAttributes: { cancel_at: null },
  });

  if (response.status !== 200) {
    throw new Error(`Scheduling her end answered ${response.status}.`);
  }
}

function liftEndInStripe(): Promise<Response> {
  return lifecycle.deliverEvent({
    id: "evt_integration_lifted",
    type: "customer.subscription.updated",
    object: stripeSubscriptionObject(),
    previousAttributes: { cancel_at: toUnixSeconds(SCHEDULED_END) },
  });
}

async function openCheckout(startChoice = "immediate") {
  const sentLink = await journey.sendPaymentLinkAfterEndedCall();
  const response = await journey.startCheckout({
    bundleId: "3-months",
    startChoice,
    token: sentLink.token,
  });

  expect(response.status).toBe(303);

  return sentLink;
}

async function countPurchases(): Promise<PurchaseCounts> {
  const [clients, subscriptions, paymentEvents] = await Promise.all(
    ["app.clients", "app.coaching_subscriptions", "app.payment_events"].map(
      (tableName) =>
        suite.postgres.countRows({
          tableName,
          values: [],
          whereClause: "true",
        }),
    ),
  );

  return {
    clients: clients ?? 0,
    paymentEvents: paymentEvents ?? 0,
    subscriptions: subscriptions ?? 0,
  };
}

async function readClients(): Promise<ClientRow[]> {
  return suite.postgres.queryRows<ClientRow>({
    sql: `
      select
        assessment_call_id as "assessmentCallId",
        first_name as "firstName",
        last_name as "lastName",
        email,
        date_of_birth::text as "dateOfBirth",
        gender,
        primary_goal as "primaryGoal",
        country,
        phone
      from app.clients
    `,
    values: [],
  });
}

async function readSubscriptions(): Promise<CoachingSubscriptionRow[]> {
  return suite.postgres.queryRows<CoachingSubscriptionRow>({
    sql: `
      select
        assessment_call_id as "assessmentCallId",
        bundle_id as "bundleId",
        months,
        tier,
        amount_cents as "amountCents",
        currency,
        stripe_customer_id as "stripeCustomerId",
        stripe_subscription_id as "stripeSubscriptionId",
        stripe_payment_intent_id as "stripePaymentIntentId",
        stripe_checkout_session_id as "stripeCheckoutSessionId",
        paid_at as "paidAt",
        start_choice as "startChoice",
        status
      from app.coaching_subscriptions
    `,
    values: [],
  });
}

async function readPaymentLinkStates(callId: string): Promise<string[]> {
  const rows = await suite.postgres.queryRows<{ state: string }>({
    sql: "select state from app.payment_links where assessment_call_id = $1",
    values: [callId],
  });

  return rows.map((row) => row.state);
}

async function readPaymentEventIds(): Promise<string[]> {
  const rows = await suite.postgres.queryRows<{ id: string }>({
    sql: "select id from app.payment_events",
    values: [],
  });

  return rows.map((row) => row.id);
}

async function countInvitations(): Promise<number> {
  return (
    (await suite.postgres.countRows({
      tableName: "app.account_invitations",
      values: [],
      whereClause: "true",
    })) ?? 0
  );
}
