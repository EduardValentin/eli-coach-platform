import type { DatabaseClient } from "~/shared/database";
import { describe, expect, it, vi } from "vitest";
import { PostgresWaitlistRepository } from "./postgres-waitlist-repository.server";

describe("PostgresWaitlistRepository availability observation", () => {
  it("counts a reduced allocation created a moment ago", async () => {
    // arrange
    const postgresWaitlistRepository = new PostgresWaitlistRepository(
      createDatabaseWithCount(1),
    );

    // act
    const entryCount =
      await postgresWaitlistRepository.countReducedPricingAllocations({
        campaignSlug: "all-bundles-launch-1",
      });

    // assert
    expect(entryCount).toBe(1);
  });
});

describe("PostgresWaitlistRepository pricing eligibility", () => {
  it("prices an email holding a reduced allocation in any campaign at the reduced tier", async () => {
    // arrange
    const database = createDatabaseWithReducedAllocations([{ id: 7 }]);
    const postgresWaitlistRepository = new PostgresWaitlistRepository(
      database.client,
    );

    // act
    const tier =
      await postgresWaitlistRepository.tierForEmail("ana@example.com");

    // assert
    expect(tier).toBe("reduced");
    expect(database.limit).toHaveBeenCalledWith(1);
  });

  it("prices an email without a reduced allocation at the regular tier", async () => {
    // arrange
    const database = createDatabaseWithReducedAllocations([]);
    const postgresWaitlistRepository = new PostgresWaitlistRepository(
      database.client,
    );

    // act
    const tier =
      await postgresWaitlistRepository.tierForEmail("ana@example.com");

    // assert
    expect(tier).toBe("regular");
  });
});

describe("PostgresWaitlistRepository pricing tiers for many emails", () => {
  it("prices each email at the reduced tier only when it holds a reduced allocation", async () => {
    // arrange
    const database = createDatabaseWithReducedEmails([
      { email: "ana@example.com" },
    ]);
    const postgresWaitlistRepository = new PostgresWaitlistRepository(
      database.client,
    );

    // act
    const tiers = await postgresWaitlistRepository.tiersForEmails([
      "ana@example.com",
      "bea@example.com",
    ]);

    // assert
    expect(tiers).toEqual(
      new Map([
        ["ana@example.com", "reduced"],
        ["bea@example.com", "regular"],
      ]),
    );
    expect(database.select).toHaveBeenCalledTimes(1);
  });

  it("asks the database nothing when no email is named", async () => {
    // arrange
    const database = createDatabaseWithReducedEmails([]);
    const postgresWaitlistRepository = new PostgresWaitlistRepository(
      database.client,
    );

    // act
    const tiers = await postgresWaitlistRepository.tiersForEmails([]);

    // assert
    expect(tiers).toEqual(new Map());
    expect(database.select).not.toHaveBeenCalled();
  });
});

function createDatabaseWithReducedAllocations(rows: readonly unknown[]) {
  const limit = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ limit });
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });

  return { client: { select } as unknown as DatabaseClient, limit };
}

function createDatabaseWithReducedEmails(rows: readonly unknown[]) {
  const where = vi.fn().mockResolvedValue(rows);
  const from = vi.fn().mockReturnValue({ where });
  const selectDistinct = vi.fn().mockReturnValue({ from });

  return {
    client: { selectDistinct } as unknown as DatabaseClient,
    select: selectDistinct,
  };
}

function createDatabaseWithCount(entryCount: number): DatabaseClient {
  const where = vi.fn().mockResolvedValue([{ entryCount }]);
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });

  return { select } as unknown as DatabaseClient;
}

describe("PostgresWaitlistRepository confirmation", () => {
  it("answers not found for an entry that no longer exists", async () => {
    // arrange
    const limit = vi.fn().mockResolvedValue([]);
    const where = vi.fn().mockReturnValue({ limit });
    const from = vi.fn().mockReturnValue({ where });
    const select = vi.fn().mockReturnValue({ from });
    const transaction = vi.fn(async (work: (tx: unknown) => unknown) =>
      work({ select }),
    );
    const postgresWaitlistRepository = new PostgresWaitlistRepository({
      transaction,
    } as unknown as DatabaseClient);

    // act
    const confirmation = await postgresWaitlistRepository.confirm({
      at: new Date("2026-12-09T10:00:00.000Z"),
      entryId: 7,
    });

    // assert
    expect(confirmation).toEqual({ status: "not_found" });
  });
});
