import { describe, expect, it, vi } from "vitest";
import type pg from "pg";

import { createTokenHasherAdapter } from "~/shared/tokens/create-token-hasher-adapter.server";
import { WAITLIST_REDUCED_PRICING_CAP } from "~/bounded-contexts/sales/waitlist/domain/waitlist";

import { ParityFailure } from "./parity-run";
import { waitlistFixtureOf, WaitlistFixture } from "./waitlist-fixture";

function poolWithFreeSpots(free: number, takenAfter: number) {
  let used = 0;
  const query = vi.fn().mockImplementation(async (sql: string) => {
    if (sql.includes("count(*)")) return { rows: [{ taken: takenAfter }] };
    if (sql.includes("insert into")) {
      used += 1;

      return { rows: used <= free ? [{ id: used }] : [] };
    }

    return { rowCount: 3, rows: [] };
  });

  return { pool: { query } as unknown as pg.Pool, query };
}

describe("waitlistFixtureOf", () => {
  it("runs the default fixture when the variable is unset or empty", () => {
    // arrange
    const unset = undefined;

    // act
    const names = [waitlistFixtureOf(unset), waitlistFixtureOf("")];

    // assert
    expect(names).toEqual(["default", "default"]);
  });

  it.each(["reduced-entry", "closed"])("accepts %s", (name) => {
    // arrange
    // act
    const fixture = waitlistFixtureOf(name);

    // assert
    expect(fixture).toBe(name);
  });

  it("refuses a fixture it does not know, naming the choices", () => {
    // arrange
    // act
    const choose = () => waitlistFixtureOf("archived");

    // assert
    expect(choose).toThrow(ParityFailure);
    expect(choose).toThrow(/default, reduced-entry, closed/);
  });
});

describe("WaitlistFixture", () => {
  describe("confirmReducedEntry", () => {
    it("fails when every reduced-price spot is already taken", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(0, WAITLIST_REDUCED_PRICING_CAP);

      // act
      const hold = new WaitlistFixture(pool).confirmReducedEntry("a@evoa.fit");

      // assert
      await expect(hold).rejects.toThrow(/No reduced-price spot is free/);
    });
  });

  describe("closeReducedPricing", () => {
    const emails = Array.from(
      { length: WAITLIST_REDUCED_PRICING_CAP },
      (_, index) => `closed-${index}@evoa.fit`,
    );

    it("signs up every email while spots are free and reports the ones it created", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(
        WAITLIST_REDUCED_PRICING_CAP,
        WAITLIST_REDUCED_PRICING_CAP,
      );

      // act
      const created = await new WaitlistFixture(pool).closeReducedPricing(
        emails,
      );

      // assert
      expect(created).toEqual(emails);
    });

    it("passes when earlier entries already hold some spots", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(7, WAITLIST_REDUCED_PRICING_CAP);

      // act
      const created = await new WaitlistFixture(pool).closeReducedPricing(
        emails,
      );

      // assert
      expect(created).toHaveLength(7);
    });

    it("fails when the spots are still open afterwards", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(
        WAITLIST_REDUCED_PRICING_CAP,
        WAITLIST_REDUCED_PRICING_CAP - 1,
      );

      // act
      const close = new WaitlistFixture(pool).closeReducedPricing(emails);

      // assert
      await expect(close).rejects.toThrow(/still open/);
    });
  });

  describe("issueConfirmationLink", () => {
    it("stores the hash the application computes for the token it hands out", async () => {
      // arrange
      const query = vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ id: 5 }] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [] });
      const pool = { query } as unknown as pg.Pool;

      // act
      const token = await new WaitlistFixture(pool).issueConfirmationLink(
        "a@evoa.fit",
        "ready",
      );

      // assert
      const [, values] = query.mock.calls[1] as [string, unknown[]];
      expect(values[1]).toBe(5);
      expect(values[2]).toBe(createTokenHasherAdapter().sha256(token));
    });
  });

  describe("issueConfirmationLink for a replaced link", () => {
    it("stores the link as replaced so it resolves as not valid", async () => {
      // arrange
      const query = vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ id: 5 }] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [] });
      const pool = { query } as unknown as pg.Pool;

      // act
      await new WaitlistFixture(pool).issueConfirmationLink(
        "a@evoa.fit",
        "invalid",
      );

      // assert
      const [, values] = query.mock.calls[1] as [string, unknown[]];
      expect(values[3]).toBe("replaced");
    });
  });

  describe("removeEntries", () => {
    it("reports how many entries it deleted", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(0, 0);

      // act
      const removed = await new WaitlistFixture(pool).removeEntries(["a"]);

      // assert
      expect(removed).toBe(3);
    });
  });
});
