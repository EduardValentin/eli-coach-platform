// @vitest-environment happy-dom

import { describe, expect, it } from "vitest";

import { createStoreCartStore } from "./cart";

describe("createStoreCartStore", () => {
  it("starts a visitor with no saved choice in lei", () => {
    // arrange
    // act
    const cart = createStoreCartStore(null);

    // assert
    expect(cart.getState().currency).toBe("RON");
  });

  it("shows the currency her timezone suggests", () => {
    // arrange
    const cart = createStoreCartStore(null);

    // act
    cart.getState().showFirstSeenCurrency("Europe/Berlin");

    // assert
    expect(cart.getState().currency).toBe("EUR");
  });

  it("keeps a saved choice whatever the timezone", () => {
    // arrange
    const cart = createStoreCartStore("USD");

    // act
    cart.getState().showFirstSeenCurrency("Europe/Bucharest");

    // assert
    expect(cart.getState().currency).toBe("USD");
  });

  it("keeps a currency chosen before the timezone was read", () => {
    // arrange
    const cart = createStoreCartStore(null);
    cart.getState().setCurrency("USD");

    // act
    cart.getState().showFirstSeenCurrency("Europe/Berlin");

    // assert
    expect(cart.getState().currency).toBe("USD");
  });

  it("keeps carts isolated between provider trees", () => {
    // arrange
    const firstCart = createStoreCartStore("EUR");
    const secondCart = createStoreCartStore("EUR");

    // act
    firstCart.getState().addProduct("hormone-harmony");

    // assert
    expect(firstCart.getState().productSlugs).toEqual(["hormone-harmony"]);
    expect(secondCart.getState().productSlugs).toEqual([]);
  });
});
