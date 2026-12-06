import type Stripe from "stripe";
import { describe, expect, it } from "vitest";

import { coachingProductId } from "./stripe-subscriptions";

const PRODUCT_ID = "e2e_coaching_subscription";

function stripeError(code: string): Error {
  return Object.assign(new Error(code), { code });
}

function stripeWhereProductAppears(appearsAfter: "create" | "other-worker") {
  let exists = false;

  return {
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
  } as unknown as Stripe;
}

describe("coachingProductId", () => {
  it("creates the shared coaching product when Stripe has none", async () => {
    // arrange
    const stripe = stripeWhereProductAppears("create");

    // act
    const productId = await coachingProductId(stripe);

    // assert
    expect(productId).toBe(PRODUCT_ID);
  });

  it("uses the product another worker created between the look-up and the creation", async () => {
    // arrange
    const stripe = stripeWhereProductAppears("other-worker");

    // act
    const productId = await coachingProductId(stripe);

    // assert
    expect(productId).toBe(PRODUCT_ID);
  });
});
