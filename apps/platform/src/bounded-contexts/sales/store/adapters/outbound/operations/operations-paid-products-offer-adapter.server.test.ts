import { describe, expect, it, vi } from "vitest";

import { OperationsPaidProductsOfferAdapter } from "./operations-paid-products-offer-adapter.server";

describe("OperationsPaidProductsOfferAdapter", () => {
  it("offers paid products when STORE_PAID_PRODUCTS is on", async () => {
    // arrange
    const isOn = vi.fn(async (flag: string) => flag === "STORE_PAID_PRODUCTS");
    const adapter = new OperationsPaidProductsOfferAdapter({ isOn });

    // act
    const offered = await adapter.areOffered();

    // assert
    expect(offered).toBe(true);
    expect(isOn).toHaveBeenCalledWith("STORE_PAID_PRODUCTS");
  });

  it("declines when the flag is off", async () => {
    // arrange
    const adapter = new OperationsPaidProductsOfferAdapter({
      isOn: async () => false,
    });

    // act
    const offered = await adapter.areOffered();

    // assert
    expect(offered).toBe(false);
  });

  it("declines when the flag cannot be read", async () => {
    // arrange
    const adapter = new OperationsPaidProductsOfferAdapter({
      isOn: () => Promise.reject(new Error("database unavailable")),
    });

    // act
    const offered = await adapter.areOffered();

    // assert
    expect(offered).toBe(false);
  });
});
