import { COACHING_SUBSCRIPTION_PURPOSE } from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import { PAYMENT_PURPOSE_METADATA_KEY } from "~/bounded-contexts/sales/shared/payments/adapters/outbound/payment-purpose.server";
import type Stripe from "stripe";

import { SEEDED_BUNDLE, SEEDED_TIER, type StartChoice } from "./paid-clients";
import { registerCustomerForCleanup } from "./stripe-cleanup";
import { createStripeTestClient } from "./stripe-environment";

export type HeldSubscriptionSeed = {
  email: string;
  assessmentCallId: string;
  start: StartChoice;
};

export type StripeTestCard = {
  paymentMethodId: string;
  brand: string;
  lastFour: string;
  expiryMonth: number;
  expiryYear: number;
};

export type StripeTestSubscription = {
  customerId: string;
  subscriptionId: string;
  paymentIntentId: string;
  amountCents: number;
  currency: string;
  card: StripeTestCard;
};

export type StripeChange = { requestId: string };

export type StripeRefund = StripeChange & { chargeId: string };

const TEST_CARD_PAYMENT_METHOD = "pm_card_visa";
const COACHING_PRODUCT_ID = "e2e_coaching_subscription";
const RESOURCE_MISSING = "resource_missing";
const RESOURCE_ALREADY_EXISTS = "resource_already_exists";
const MILLISECONDS_PER_SECOND = 1_000;

export async function createHeldStripeSubscription(
  seed: HeldSubscriptionSeed,
  cleanupScope: string,
): Promise<StripeTestSubscription> {
  const stripe = createStripeTestClient();
  const customer = await stripe.customers.create({
    email: seed.email,
    metadata: { assessmentCallId: seed.assessmentCallId },
  });
  registerCustomerForCleanup(customer.id, cleanupScope);
  const card = await payByDefaultWithTestCard(stripe, customer.id);
  const amountCents = SEEDED_BUNDLE.totalCents(SEEDED_TIER);
  const subscription = await stripe.subscriptions.create({
    customer: customer.id,
    items: [
      {
        price_data: {
          currency: SEEDED_BUNDLE.currency,
          unit_amount: amountCents,
          product: await coachingProductId(stripe),
          recurring: {
            interval: "month",
            interval_count: SEEDED_BUNDLE.months,
          },
        },
      },
    ],
    metadata: coachingMetadata(seed),
  });
  await stripe.subscriptions.update(subscription.id, {
    pause_collection: { behavior: "void" },
  });

  return {
    customerId: customer.id,
    subscriptionId: subscription.id,
    paymentIntentId: await firstPaymentIntentId(stripe, subscription),
    amountCents,
    currency: SEEDED_BUNDLE.currency,
    card,
  };
}

export async function readStripeSubscription(
  subscriptionId: string,
): Promise<Stripe.Subscription> {
  return createStripeTestClient().subscriptions.retrieve(subscriptionId);
}

export async function readCheckoutSubscription(
  sessionId: string,
): Promise<Stripe.Subscription> {
  const session = await createStripeTestClient().checkout.sessions.retrieve(
    sessionId,
    { expand: ["subscription"] },
  );

  if (!session.subscription || typeof session.subscription === "string") {
    throw new Error(`Checkout Session ${sessionId} carries no subscription.`);
  }

  return session.subscription;
}

export async function refundPartInStripe(
  subscription: StripeTestSubscription,
  amountCents: number,
): Promise<StripeRefund> {
  const stripe = createStripeTestClient();
  const chargeId = await firstChargeId(stripe, subscription);
  const refund = await stripe.refunds.create({
    charge: chargeId,
    amount: amountCents,
  });

  return { chargeId, requestId: refund.lastResponse.requestId };
}

export async function refundRestInStripe(
  subscription: StripeTestSubscription,
): Promise<StripeRefund> {
  const stripe = createStripeTestClient();
  const chargeId = await firstChargeId(stripe, subscription);
  const refund = await stripe.refunds.create({ charge: chargeId });

  return { chargeId, requestId: refund.lastResponse.requestId };
}

export async function attachCardInStripe(
  subscription: StripeTestSubscription,
  testPaymentMethod: string,
): Promise<StripeChange & { card: StripeTestCard }> {
  const attached = await createStripeTestClient().paymentMethods.attach(
    testPaymentMethod,
    { customer: subscription.customerId },
  );

  if (!attached.card) {
    throw new Error(`Payment method ${attached.id} carries no card.`);
  }

  return {
    card: {
      paymentMethodId: attached.id,
      brand: attached.card.brand,
      lastFour: attached.card.last4,
      expiryMonth: attached.card.exp_month,
      expiryYear: attached.card.exp_year,
    },
    requestId: attached.lastResponse.requestId,
  };
}

export async function detachCardInStripe(
  paymentMethodId: string,
): Promise<StripeChange> {
  const detached =
    await createStripeTestClient().paymentMethods.detach(paymentMethodId);

  return { requestId: detached.lastResponse.requestId };
}

export async function cancelInStripe(
  subscription: StripeTestSubscription,
): Promise<StripeChange> {
  const cancelled = await createStripeTestClient().subscriptions.cancel(
    subscription.subscriptionId,
  );

  return { requestId: cancelled.lastResponse.requestId };
}

export async function scheduleEndInStripe(
  subscription: StripeTestSubscription,
  endsAt: Date,
): Promise<StripeChange> {
  const scheduled = await createStripeTestClient().subscriptions.update(
    subscription.subscriptionId,
    { cancel_at: Math.floor(endsAt.getTime() / MILLISECONDS_PER_SECOND) },
  );

  return { requestId: scheduled.lastResponse.requestId };
}

export async function liftScheduledEndInStripe(
  subscription: StripeTestSubscription,
): Promise<StripeChange> {
  const lifted = await createStripeTestClient().subscriptions.update(
    subscription.subscriptionId,
    { cancel_at: "" },
  );

  return { requestId: lifted.lastResponse.requestId };
}

async function payByDefaultWithTestCard(
  stripe: Stripe,
  customerId: string,
): Promise<StripeTestCard> {
  const paymentMethod = await stripe.paymentMethods.attach(
    TEST_CARD_PAYMENT_METHOD,
    { customer: customerId },
  );
  await stripe.customers.update(customerId, {
    invoice_settings: { default_payment_method: paymentMethod.id },
  });

  if (!paymentMethod.card) {
    throw new Error(`Payment method ${paymentMethod.id} carries no card.`);
  }

  return {
    paymentMethodId: paymentMethod.id,
    brand: paymentMethod.card.brand,
    lastFour: paymentMethod.card.last4,
    expiryMonth: paymentMethod.card.exp_month,
    expiryYear: paymentMethod.card.exp_year,
  };
}

export async function coachingProductId(stripe: Stripe): Promise<string> {
  try {
    return (await stripe.products.retrieve(COACHING_PRODUCT_ID)).id;
  } catch (error) {
    if (errorCodeOf(error) !== RESOURCE_MISSING) {
      throw error;
    }

    return createCoachingProduct(stripe);
  }
}

async function createCoachingProduct(stripe: Stripe): Promise<string> {
  try {
    const product = await stripe.products.create({
      id: COACHING_PRODUCT_ID,
      name: SEEDED_BUNDLE.title,
    });

    return product.id;
  } catch (error) {
    if (errorCodeOf(error) !== RESOURCE_ALREADY_EXISTS) {
      throw error;
    }

    return (await stripe.products.retrieve(COACHING_PRODUCT_ID)).id;
  }
}

function errorCodeOf(error: unknown): string | undefined {
  return (error as { code?: string }).code;
}

function coachingMetadata(seed: HeldSubscriptionSeed): Record<string, string> {
  return {
    [PAYMENT_PURPOSE_METADATA_KEY]: COACHING_SUBSCRIPTION_PURPOSE,
    assessmentCallId: seed.assessmentCallId,
    bundleId: SEEDED_BUNDLE.id,
    months: String(SEEDED_BUNDLE.months),
    tier: SEEDED_TIER,
    startChoice: seed.start,
  };
}

async function firstPaymentIntentId(
  stripe: Stripe,
  subscription: Stripe.Subscription,
): Promise<string> {
  const invoiceId =
    typeof subscription.latest_invoice === "string"
      ? subscription.latest_invoice
      : subscription.latest_invoice?.id;

  if (!invoiceId) {
    throw new Error(`Subscription ${subscription.id} has no invoice.`);
  }

  const invoice = await stripe.invoices.retrieve(invoiceId, {
    expand: ["payments"],
  });
  const paid = invoice.payments?.data.find(
    (payment) => payment.status === "paid",
  );
  const paymentIntent = paid?.payment.payment_intent;

  if (!paymentIntent) {
    throw new Error(`Invoice ${invoiceId} carries no paid payment intent.`);
  }

  return typeof paymentIntent === "string" ? paymentIntent : paymentIntent.id;
}

async function firstChargeId(
  stripe: Stripe,
  subscription: StripeTestSubscription,
): Promise<string> {
  const charges = await stripe.charges.list({
    customer: subscription.customerId,
  });
  const first = charges.data.at(-1);

  if (!first) {
    throw new Error(`Customer ${subscription.customerId} was never charged.`);
  }

  return first.id;
}
