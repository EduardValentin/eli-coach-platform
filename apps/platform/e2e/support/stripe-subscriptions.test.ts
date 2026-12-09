import type Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";

import { createHeldStripeSubscription } from "./stripe-subscriptions";

vi.mock("./stripe-cleanup", () => ({ registerCustomerForCleanup: vi.fn() }));

const PRODUCT_ID = "e2e_coaching_subscription";

const SEED = {
  email: "held@example.test",
  assessmentCallId: "call-id",
  start: "waiting",
} as const;

function stripeError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

function stripeWhereProductAppears(appearsAfter: "create" | "other-worker") {
  let exists = false;
  const subscriptionCreations: Stripe.SubscriptionCreateParams[] = [];

  const stripe = {
    products: {
      retrieve: async (id: string) => {
        if (!exists) {
          if (appearsAfter === "other-worker") {
            exists = true;
          }

          throw stripeError("resource_missing");
        }

        return { id };
      },
      create: async ({ id }: { id: string }) => {
        if (exists) {
          throw stripeError("resource_already_exists");
        }

        exists = true;
        return { id };
      },
    },
    customers: {
      create: async () => ({ id: "cus_1" }),
      update: async () => ({}),
    },
    paymentMethods: {
      attach: async () => ({
        id: "pm_1",
        card: { brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030 },
      }),
    },
    subscriptions: {
      create: async (params: Stripe.SubscriptionCreateParams) => {
        subscriptionCreations.push(params);

        return { id: "sub_1", latest_invoice: "in_1" };
      },
      update: async () => ({}),
    },
    invoices: {
      retrieve: async () => ({
        payments: {
          data: [{ status: "paid", payment: { payment_intent: "pi_1" } }],
        },
      }),
    },
  } as unknown as Stripe;

  return { stripe, subscriptionCreations };
}

function productOf(creation: Stripe.SubscriptionCreateParams | undefined) {
  return creation?.items?.[0]?.price_data?.product;
}

describe("coaching product of a held subscription", () => {
  it("creates the shared coaching product when Stripe has none", async () => {
    // arrange
    const { stripe, subscriptionCreations } =
      stripeWhereProductAppears("create");

    // act
    await createHeldStripeSubscription(SEED, "scope", stripe);

    // assert
    expect(productOf(subscriptionCreations[0])).toBe(PRODUCT_ID);
  });

  it("uses the product another worker created between the look-up and the creation", async () => {
    // arrange
    const { stripe, subscriptionCreations } =
      stripeWhereProductAppears("other-worker");

    // act
    await createHeldStripeSubscription(SEED, "scope", stripe);

    // assert
    expect(productOf(subscriptionCreations[0])).toBe(PRODUCT_ID);
  });
});
