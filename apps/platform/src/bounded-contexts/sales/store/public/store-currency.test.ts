import { describe, expect, it } from "vitest";

import {
  firstSeenStoreCurrency,
  formatStoreAmount,
  formatStorePrice,
  readSavedStoreCurrency,
  STORE_CURRENCY_COOKIE_NAME,
} from "./store-currency";

describe("reading the saved store currency", () => {
  it.each([
    [null, null],
    [`theme=dark; ${STORE_CURRENCY_COOKIE_NAME}=USD; other=1`, "USD"],
    [`${STORE_CURRENCY_COOKIE_NAME}=RON`, "RON"],
    [`${STORE_CURRENCY_COOKIE_NAME}=GBP`, null],
    [`${STORE_CURRENCY_COOKIE_NAME}=ron`, null],
    [`${STORE_CURRENCY_COOKIE_NAME}=`, null],
    [`x${STORE_CURRENCY_COOKIE_NAME}=USD`, null],
  ])("reads %o as %o", (cookieHeader, saved) => {
    // arrange
    // act
    const currency = readSavedStoreCurrency(cookieHeader);

    // assert
    expect(currency).toBe(saved);
  });
});

describe("the first-seen store currency", () => {
  it.each(["Europe/Bucharest"])("shows lei in %s", (timeZone) => {
    // arrange
    // act
    const currency = firstSeenStoreCurrency(timeZone);

    // assert
    expect(currency).toBe("RON");
  });

  it.each([
    "Europe/Berlin",
    "Europe/London",
    "Europe/Zurich",
    "Europe/Oslo",
    "Europe/Chisinau",
    "Europe/Istanbul",
    "Europe/Moscow",
    "Europe/Kiev",
    "Europe/Kyiv",
    "Asia/Nicosia",
    "Asia/Famagusta",
    "Asia/Istanbul",
    "Atlantic/Canary",
    "Atlantic/Madeira",
    "Atlantic/Azores",
    "Atlantic/Faroe",
    "Atlantic/Faeroe",
    "Atlantic/Reykjavik",
    "Arctic/Longyearbyen",
    "Atlantic/Jan_Mayen",
  ])("shows euros in %s", (timeZone) => {
    // arrange
    // act
    const currency = firstSeenStoreCurrency(timeZone);

    // assert
    expect(currency).toBe("EUR");
  });

  it.each([
    "America/New_York",
    "Asia/Tokyo",
    "Africa/Cairo",
    "Australia/Sydney",
    "Atlantic/Bermuda",
  ])("shows dollars in %s", (timeZone) => {
    // arrange
    // act
    const currency = firstSeenStoreCurrency(timeZone);

    // assert
    expect(currency).toBe("USD");
  });

  it.each([
    null,
    "",
    "UTC",
    "GMT",
    "Etc/UTC",
    "Etc/GMT+2",
    "Etc/Unknown",
    "CET",
  ])("keeps lei when the timezone %o names no place", (timeZone) => {
    // arrange
    // act
    const currency = firstSeenStoreCurrency(timeZone);

    // assert
    expect(currency).toBe("RON");
  });
});

describe("formatting a store price", () => {
  it("writes the euro amount with the symbol first and two decimals", () => {
    // arrange
    const price = { ronCents: 19900, eurCents: 3900, usdCents: 4500 };

    // act
    const formatted = formatStorePrice(price, "EUR");

    // assert
    expect(formatted).toBe("€39.00");
  });

  it("writes the dollar amount with the symbol first and two decimals", () => {
    // arrange
    const price = { ronCents: 19900, eurCents: 3900, usdCents: 4500 };

    // act
    const formatted = formatStorePrice(price, "USD");

    // assert
    expect(formatted).toBe("$45.00");
  });

  it("keeps the cents and groups the thousands", () => {
    // arrange
    const price = { ronCents: 6172835, eurCents: 1234567, usdCents: 99 };

    // act
    const euros = formatStorePrice(price, "EUR");
    const dollars = formatStorePrice(price, "USD");

    // assert
    expect(euros).toBe("€12,345.67");
    expect(dollars).toBe("$0.99");
  });
});

describe("formatting a lei amount", () => {
  it.each([
    [19900, "199.00 lei"],
    [123456, "1,234.56 lei"],
    [100, "1.00 lei"],
    [99_999_999, "999,999.99 lei"],
  ])("writes %i minor units as %s", (amountMinorUnits, expected) => {
    // arrange
    // act
    const formatted = formatStoreAmount(amountMinorUnits, "RON");

    // assert
    expect(formatted).toBe(expected);
  });

  it("writes a price in lei with the amount first and the unit after", () => {
    // arrange
    const price = { ronCents: 19900, eurCents: 3900, usdCents: 4500 };

    // act
    const formatted = formatStorePrice(price, "RON");

    // assert
    expect(formatted).toBe("199.00 lei");
  });
});

describe("formatting a store amount", () => {
  it("writes an order amount in minor units in the order's currency", () => {
    // arrange
    const amounts = [
      { amountMinorUnits: 6800, currency: "EUR" as const },
      { amountMinorUnits: 7800, currency: "USD" as const },
    ];

    // act
    const formatted = amounts.map(({ amountMinorUnits, currency }) =>
      formatStoreAmount(amountMinorUnits, currency),
    );

    // assert
    expect(formatted).toEqual(["€68.00", "$78.00"]);
  });
});
