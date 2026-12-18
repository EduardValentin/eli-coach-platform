import { describe, expect, it } from "vitest";

import { ProductPrice } from "./product-price";

describe("ProductPrice.parse", () => {
  it("accepts whole minor units for every currency", () => {
    // arrange
    const input = { ronCents: 19900, eurCents: 3900, usdCents: 4500 };

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result.status).toBe("valid");
    expect(
      result.status === "valid" ? result.price.toSnapshot() : null,
    ).toEqual({ ronCents: 19900, eurCents: 3900, usdCents: 4500 });
  });

  it.each([
    ["the lowest amount", 1],
    ["the ceiling", 99_999_999],
  ])("accepts %s", (_label, amount) => {
    // arrange
    const input = { ronCents: amount, eurCents: amount, usdCents: amount };

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result.status).toBe("valid");
  });

  it("names the lei amount when only euros and dollars are given", () => {
    // arrange
    const input = { eurCents: 3900, usdCents: 4500 };

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [{ code: "missing_price", currency: "RON" }],
    });
  });

  it("names the currency whose amount is missing", () => {
    // arrange
    const input = { ronCents: 19900, eurCents: 3900 };

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [{ code: "missing_price", currency: "USD" }],
    });
  });

  it("reports every currency when no amount is given", () => {
    // arrange
    const input = {};

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [
        { code: "missing_price", currency: "RON" },
        { code: "missing_price", currency: "EUR" },
        { code: "missing_price", currency: "USD" },
      ],
    });
  });

  it("refuses an amount that is not a whole number of minor units", () => {
    // arrange
    const input = { ronCents: 19900, eurCents: 39.5, usdCents: 4500 };

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [{ code: "price_not_whole_minor_units", currency: "EUR" }],
    });
  });

  it("refuses a lei amount that is not a whole number of minor units", () => {
    // arrange
    const input = { ronCents: 199.5, eurCents: 3900, usdCents: 4500 };

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [{ code: "price_not_whole_minor_units", currency: "RON" }],
    });
  });

  it.each([
    ["zero", 0],
    ["an amount above the ceiling", 100_000_000],
  ])("refuses a lei amount of %s with the accepted range", (_label, amount) => {
    // arrange
    const input = { ronCents: amount, eurCents: 3900, usdCents: 4500 };

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [
        {
          code: "price_out_of_range",
          currency: "RON",
          minimum: 1,
          maximum: 99_999_999,
        },
      ],
    });
  });

  it.each([
    ["zero", 0],
    ["a negative amount", -100],
    ["an amount above the ceiling", 100_000_000],
  ])("refuses %s with the accepted range", (_label, amount) => {
    // arrange
    const input = { ronCents: 19900, eurCents: 3900, usdCents: amount };

    // act
    const result = ProductPrice.parse(input);

    // assert
    expect(result).toEqual({
      status: "invalid",
      issues: [
        {
          code: "price_out_of_range",
          currency: "USD",
          minimum: 1,
          maximum: 99_999_999,
        },
      ],
    });
  });
});

describe("ProductPrice.equals", () => {
  it("treats the same amounts as the same price", () => {
    // arrange
    const price = ProductPrice.reconstitute({
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });
    const other = ProductPrice.reconstitute({
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });

    // act
    const equal = price.equals(other);

    // assert
    expect(equal).toBe(true);
  });

  it("treats a different lei amount as a different price", () => {
    // arrange
    const price = ProductPrice.reconstitute({
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });
    const other = ProductPrice.reconstitute({
      ronCents: 24900,
      eurCents: 3900,
      usdCents: 4500,
    });

    // act
    const equal = price.equals(other);

    // assert
    expect(equal).toBe(false);
  });

  it("treats a different amount in either currency as a different price", () => {
    // arrange
    const price = ProductPrice.reconstitute({
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });
    const other = ProductPrice.reconstitute({
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4600,
    });

    // act
    const equal = price.equals(other);

    // assert
    expect(equal).toBe(false);
  });
});

describe("ProductPrice.amountIn", () => {
  it("reads the fixed amount for each currency", () => {
    // arrange
    const price = ProductPrice.reconstitute({
      ronCents: 19900,
      eurCents: 3900,
      usdCents: 4500,
    });

    // act
    const amounts = [
      price.amountIn("RON"),
      price.amountIn("EUR"),
      price.amountIn("USD"),
    ];

    // assert
    expect(amounts).toEqual([19900, 3900, 4500]);
  });
});
