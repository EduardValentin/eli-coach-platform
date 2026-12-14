import { describe, expect, it } from "vitest";

import type { PromoSignupRow } from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";
import { SAMPLE_PROMO_SIGNUPS } from "~test-support/promo-signups";

import {
  emptySignupsCopy,
  formatSignupDate,
  haveOnlyPromoSignupParamsChanged,
  parsePromoSignupSelection,
  PROMO_STATUS_BADGE_TONES,
  PROMO_STATUS_LABELS,
  promoCountsOf,
  promoFilterOf,
  promoOptionsOf,
  promoSignupPageOf,
  signupCountLabel,
  signupsMatching,
  statusCountsOf,
  type PromoSignupSelection,
} from "./promo-signup-listing";

const NO_FILTERS: PromoSignupSelection = {
  promo: "all",
  query: "",
  status: "all",
};

const PROMO_A = { id: "a", name: "Promo A" };
const PROMO_B = { id: "b", name: "b" };

const PROMOS_URL = "http://localhost/coach/promos";

function signup(overrides: Partial<PromoSignupRow>): PromoSignupRow {
  return {
    email: "a@example.com",
    id: 1,
    promo: PROMO_A,
    signedUpAt: "2026-12-01T12:00:00Z",
    status: "not-confirmed",
    ...overrides,
  };
}

const TWO_PROMOS: readonly PromoSignupRow[] = [
  signup({ id: 1, promo: PROMO_A, signedUpAt: "2026-11-20T12:00:00Z" }),
  signup({
    id: 2,
    promo: PROMO_B,
    signedUpAt: "2026-12-01T12:00:00Z",
    status: "reduced-price",
  }),
  signup({ id: 3, promo: PROMO_A, signedUpAt: "2026-11-25T12:00:00Z" }),
  signup({
    id: 4,
    promo: PROMO_B,
    signedUpAt: "2026-11-01T12:00:00Z",
    status: "regular-price",
  }),
];

function ids(signups: readonly PromoSignupRow[]): number[] {
  return signups.map((listed) => listed.id);
}

describe("signupsMatching", () => {
  it("searches emails case-insensitively, keeping the listed order", () => {
    // arrange
    const selection = { ...NO_FILTERS, query: "ANA" };

    // act
    const emails = signupsMatching(SAMPLE_PROMO_SIGNUPS, selection).map(
      (listed) => listed.email,
    );

    // assert
    expect(emails).toEqual([
      "ana.popescu@example.com",
      "ioana.dumitru@example.com",
      "diana.ilie@example.com",
      "roxana.vasile@example.com",
    ]);
  });

  it("filters by a literal plus sign", () => {
    // arrange
    const rows = [
      signup({ email: "a+b@example.com", id: 1 }),
      signup({ email: "ab@example.com", id: 2 }),
    ];

    // act
    const matches = signupsMatching(rows, { ...NO_FILTERS, query: "+" });

    // assert
    expect(ids(matches)).toEqual([1]);
  });

  it.each([".", "%"])("matches %s as a literal character", (query) => {
    // arrange
    const rows = [
      signup({ email: `a${query}b@example`, id: 1 }),
      signup({ email: "axb@example", id: 2 }),
    ];

    // act
    const matches = signupsMatching(rows, { ...NO_FILTERS, query });

    // assert
    expect(ids(matches)).toEqual([1]);
  });

  it("returns only the chosen promo's sign-ups", () => {
    // arrange
    const selection = { ...NO_FILTERS, promo: "b" };

    // act
    const matches = signupsMatching(TWO_PROMOS, selection);

    // assert
    expect(ids(matches)).toEqual([2, 4]);
  });
});

describe("statusCountsOf", () => {
  it("counts every status and ignores the chosen one", () => {
    // arrange
    const selection = { ...NO_FILTERS, status: "reduced-price" } as const;

    // act
    const counts = statusCountsOf(SAMPLE_PROMO_SIGNUPS, selection);

    // assert
    expect(counts).toEqual({
      all: 12,
      "not-confirmed": 4,
      "reduced-price": 5,
      "regular-price": 3,
    });
  });

  it("counts an email once per promo", () => {
    // arrange
    const rows = [
      signup({ email: "same@example.com", id: 1, promo: PROMO_A }),
      signup({ email: "same@example.com", id: 2, promo: PROMO_B }),
    ];

    // act
    const counts = statusCountsOf(rows, NO_FILTERS);

    // assert
    expect(counts.all).toBe(2);
    expect(counts["not-confirmed"]).toBe(2);
  });

  it("counts only the chosen promo's sign-ups", () => {
    // arrange
    const selection = { ...NO_FILTERS, promo: "b" };

    // act
    const counts = statusCountsOf(TWO_PROMOS, selection);

    // assert
    expect(counts).toEqual({
      all: 2,
      "not-confirmed": 0,
      "reduced-price": 1,
      "regular-price": 1,
    });
  });
});

describe("promoCountsOf", () => {
  it("counts every promo and their total", () => {
    // arrange, act
    const counts = promoCountsOf(SAMPLE_PROMO_SIGNUPS, NO_FILTERS);

    // assert
    expect(counts).toEqual({ all: 12, "all-bundles-launch-1": 12 });
  });

  it("ignores the chosen promo", () => {
    // arrange
    const rows = [
      signup({ id: 1, promo: PROMO_A }),
      signup({ id: 2, promo: PROMO_A }),
      signup({ id: 3, promo: PROMO_B }),
    ];

    // act
    const counts = promoCountsOf(rows, { ...NO_FILTERS, promo: "b" });

    // assert
    expect(counts).toEqual({ a: 2, all: 3, b: 1 });
  });

  it("respects the chosen status and the search", () => {
    // arrange
    const byStatus = { ...NO_FILTERS, status: "not-confirmed" } as const;
    const bySearch = { ...NO_FILTERS, query: "ana" };

    // act
    const statusCounts = promoCountsOf(SAMPLE_PROMO_SIGNUPS, byStatus);
    const searchCounts = promoCountsOf(SAMPLE_PROMO_SIGNUPS, bySearch);

    // assert
    expect(statusCounts).toEqual({ all: 4, "all-bundles-launch-1": 4 });
    expect(searchCounts).toEqual({ all: 4, "all-bundles-launch-1": 4 });
  });

  it("keeps a promo that no sign-up matches at zero", () => {
    // arrange
    const rows = [
      signup({ email: "x@example.com", id: 1, promo: PROMO_A }),
      signup({ email: "y@example.com", id: 2, promo: PROMO_B }),
    ];

    // act
    const counts = promoCountsOf(rows, { ...NO_FILTERS, query: "x@" });

    // assert
    expect(counts).toEqual({ a: 1, all: 1, b: 0 });
  });
});

describe("promoOptionsOf", () => {
  it("lists each promo once, newest sign-up first, named by its slug when it has no name", () => {
    // arrange, act
    const options = promoOptionsOf(TWO_PROMOS);

    // assert
    expect(options).toEqual([
      { id: "b", name: "b" },
      { id: "a", name: "Promo A" },
    ]);
  });
});

describe("promoFilterOf", () => {
  it("offers every promo after all promos, labelled by name", () => {
    // arrange, act
    const filter = promoFilterOf(TWO_PROMOS);

    // assert
    expect(filter.options).toEqual(["all", "b", "a"]);
    expect(filter.labels).toEqual({ a: "Promo A", all: "All promos", b: "b" });
  });
});

describe("formatSignupDate", () => {
  it("dates a late-evening UTC sign-up by the coach's day", () => {
    // arrange, act
    const date = formatSignupDate("2026-12-11T23:30:00Z", "Europe/Bucharest");

    // assert
    expect(date).toBe("Dec 12, 2026");
  });

  it("pads the day to two digits", () => {
    // arrange, act
    const date = formatSignupDate("2026-12-09T12:00:00Z", "Europe/Bucharest");

    // assert
    expect(date).toBe("Dec 09, 2026");
  });
});

describe("signupCountLabel", () => {
  it.each([
    [1, "1 sign-up"],
    [12, "12 sign-ups"],
  ])("reads %i as %s", (count, label) => {
    // arrange, act
    const read = signupCountLabel(count);

    // assert
    expect(read).toBe(label);
  });
});

describe("parsePromoSignupSelection", () => {
  it("reads the chosen promo, status and search", () => {
    // arrange
    const params = new URLSearchParams(
      "promo=all-bundles-launch-1&status=reduced-price&q=ana",
    );

    // act
    const selection = parsePromoSignupSelection(params, SAMPLE_PROMO_SIGNUPS);

    // assert
    expect(selection).toEqual({
      promo: "all-bundles-launch-1",
      query: "ana",
      status: "reduced-price",
    });
  });

  it("falls back to all for an unknown promo or status", () => {
    // arrange
    const params = new URLSearchParams("promo=nope&status=nope");

    // act
    const selection = parsePromoSignupSelection(params, SAMPLE_PROMO_SIGNUPS);

    // assert
    expect(selection).toEqual(NO_FILTERS);
  });
});

describe("promoSignupPageOf", () => {
  it("shows the first ten sign-ups on page 1", () => {
    // arrange, act
    const view = promoSignupPageOf(SAMPLE_PROMO_SIGNUPS, 1);

    // assert
    expect(view.items).toEqual(SAMPLE_PROMO_SIGNUPS.slice(0, 10));
  });

  it("shows the eleventh and twelfth sign-ups on page 2", () => {
    // arrange, act
    const view = promoSignupPageOf(SAMPLE_PROMO_SIGNUPS, 2);

    // assert
    expect(view.items).toEqual(SAMPLE_PROMO_SIGNUPS.slice(10));
  });

  it("shows the last page for a page past the end", () => {
    // arrange, act
    const view = promoSignupPageOf(SAMPLE_PROMO_SIGNUPS, 999);

    // assert
    expect(view.page).toBe(2);
    expect(view.items).toEqual(SAMPLE_PROMO_SIGNUPS.slice(10));
  });
});

describe("emptySignupsCopy", () => {
  it("says nobody signed up yet when there are no sign-ups and no filter", () => {
    // arrange, act
    const copy = emptySignupsCopy({ selection: NO_FILTERS, total: 0 });

    // assert
    expect(copy).toEqual({
      description: "Sign-ups appear here when someone joins a promo.",
      title: "No promo sign-ups yet",
    });
  });

  it.each([
    [
      "sign-ups exist but none match",
      12,
      { ...NO_FILTERS, status: "regular-price" as const, query: "nobody" },
    ],
    [
      "a search finds nothing in an empty list",
      0,
      { ...NO_FILTERS, query: "x" },
    ],
  ])("says no sign-ups match when %s", (_, total, selection) => {
    // arrange, act
    const copy = emptySignupsCopy({ selection, total });

    // assert
    expect(copy).toEqual({
      description: "Try a different search, promo or status.",
      title: "No sign-ups match these filters",
    });
  });
});

describe("promo status presentation", () => {
  it("names each status and gives it a badge tone", () => {
    // arrange, act
    const presented = {
      labels: PROMO_STATUS_LABELS,
      tones: PROMO_STATUS_BADGE_TONES,
    };

    // assert
    expect(presented).toEqual({
      labels: {
        "not-confirmed": "Not confirmed",
        "reduced-price": "Reduced price",
        "regular-price": "Regular price",
      },
      tones: {
        "not-confirmed": "muted",
        "reduced-price": "success",
        "regular-price": "secondary",
      },
    });
  });
});

describe("haveOnlyPromoSignupParamsChanged", () => {
  it("keeps the loaded sign-ups when only the listing params change", () => {
    // arrange
    const urls = {
      currentUrl: new URL(`${PROMOS_URL}?q=a`),
      nextUrl: new URL(`${PROMOS_URL}?q=ab&page=2`),
    };

    // act
    const onlyListing = haveOnlyPromoSignupParamsChanged(urls);

    // assert
    expect(onlyListing).toBe(true);
  });

  it("reloads across pathnames", () => {
    // arrange
    const urls = {
      currentUrl: new URL(`${PROMOS_URL}?q=a`),
      nextUrl: new URL("http://localhost/coach/clients?q=a"),
    };

    // act
    const onlyListing = haveOnlyPromoSignupParamsChanged(urls);

    // assert
    expect(onlyListing).toBe(false);
  });
});
