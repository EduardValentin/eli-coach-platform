import { describe, expect, it, vi } from "vitest";
import type pg from "pg";

import { createTokenHasherAdapter } from "~/shared/tokens/create-token-hasher-adapter.server";
import { WAITLIST_REDUCED_PRICING_CAP } from "~/bounded-contexts/sales/waitlist/domain/waitlist";

import type { PromoSignupSeed } from "../support/promo-signup-records";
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
    const choices = [waitlistFixtureOf(unset), waitlistFixtureOf("")];

    // assert
    expect(choices).toEqual([{ kind: "default" }, { kind: "default" }]);
  });

  it("accepts reduced-entry", () => {
    // arrange
    // act
    const choice = waitlistFixtureOf("reduced-entry");

    // assert
    expect(choice).toEqual({ kind: "reduced-entry" });
  });

  it.each(["promo-signups", "promo-signups-empty"])("accepts %s", (name) => {
    // arrange
    // act
    const choice = waitlistFixtureOf(name);

    // assert
    expect(choice).toEqual({ kind: name });
  });

  it.each([1, 2, 9, WAITLIST_REDUCED_PRICING_CAP])(
    "accepts reduced-entries:%i",
    (count) => {
      // arrange
      // act
      const choice = waitlistFixtureOf(`reduced-entries:${count}`);

      // assert
      expect(choice).toEqual({ kind: "reduced-entries", count });
    },
  );

  it.each([
    "closed",
    "archived",
    "reduced-entries",
    "reduced-entries:",
    "reduced-entries:0",
    "reduced-entries:11",
    "reduced-entries:2.5",
    "reduced-entries:two",
  ])("refuses %s, naming the choices", (name) => {
    // arrange
    // act
    const choose = () => waitlistFixtureOf(name);

    // assert
    expect(choose).toThrow(ParityFailure);
    expect(choose).toThrow(
      /default, reduced-entry, promo-signups, promo-signups-empty or reduced-entries:<n>/,
    );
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

  describe("holdExactlyReducedEntries", () => {
    const emails = (count: number) =>
      Array.from({ length: count }, (_, index) => `reduced-${index}@evoa.fit`);

    it("passes when the campaign holds exactly the entries it inserted", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(9, 9);

      // act
      const hold = new WaitlistFixture(pool).holdExactlyReducedEntries(
        emails(9),
      );

      // assert
      await expect(hold).resolves.toBeUndefined();
    });

    it("passes for none when the campaign holds none", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(0, 0);

      // act
      const hold = new WaitlistFixture(pool).holdExactlyReducedEntries([]);

      // assert
      await expect(hold).resolves.toBeUndefined();
    });

    it("fails when entries from elsewhere push the count above n", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(2, 5);

      // act
      const hold = new WaitlistFixture(pool).holdExactlyReducedEntries(
        emails(2),
      );

      // assert
      await expect(hold).rejects.toThrow(
        /holds 5 reduced-price entries, not the 2/,
      );
    });

    it("fails for the default run when the database already holds reduced entries", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(0, 1);

      // act
      const hold = new WaitlistFixture(pool).holdExactlyReducedEntries([]);

      // assert
      await expect(hold).rejects.toThrow(/not the 0/);
    });

    it("fails when spots ran out before every entry was inserted", async () => {
      // arrange
      const { pool } = poolWithFreeSpots(7, 7);

      // act
      const hold = new WaitlistFixture(pool).holdExactlyReducedEntries(
        emails(WAITLIST_REDUCED_PRICING_CAP),
      );

      // assert
      await expect(hold).rejects.toThrow(/not the 10/);
    });
  });

  describe("holdExactlyPromoSignups", () => {
    const seeds = (count: number): PromoSignupSeed[] =>
      Array.from({ length: count }, (_, index) => ({
        email: `promo-${index}@evoa.fit`,
        signedUpAt: new Date("2026-12-01T12:00:00Z"),
        status: "not-confirmed",
      }));

    it("passes when the table holds exactly the rows it inserted", async () => {
      // arrange
      const query = vi.fn().mockImplementation(async (sql: string) => ({
        rows: sql.includes("count(*)") ? [{ total: 3 }] : [],
      }));
      const pool = { query } as unknown as pg.Pool;

      // act
      const hold = new WaitlistFixture(pool).holdExactlyPromoSignups(seeds(3));

      // assert
      await expect(hold).resolves.toBeUndefined();
    });

    it("fails when rows from elsewhere sit in the table", async () => {
      // arrange
      const query = vi.fn().mockImplementation(async (sql: string) => ({
        rows: sql.includes("count(*)") ? [{ total: 5 }] : [],
      }));
      const pool = { query } as unknown as pg.Pool;

      // act
      const hold = new WaitlistFixture(pool).holdExactlyPromoSignups(seeds(3));

      // assert
      await expect(hold).rejects.toThrow(/holds 5 entries, not the 3/);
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
