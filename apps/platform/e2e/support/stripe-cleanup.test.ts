import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cleanUpRecordedStripeObjects,
  cleanUpRunStripeObjects,
  registerCustomerForCleanup,
  stripeCleanupScopeOf,
} from "./stripe-cleanup";

const deletedCustomers: string[] = [];

vi.mock("./stripe-environment", () => ({
  createStripeTestClient: () => ({
    customers: {
      del: async (customerId: string) => {
        deletedCustomers.push(customerId);
      },
    },
  }),
}));

const createdRunIds: string[] = [];

function uniqueRunId(): string {
  const runId = `test${Date.now().toString(36)}${Math.floor(Math.random() * 46_656).toString(36)}`;
  createdRunIds.push(runId);

  return runId;
}

describe("Stripe clean-up scopes", () => {
  let runId: string;

  beforeEach(() => {
    runId = uniqueRunId();
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(async () => {
    for (const createdRunId of createdRunIds.splice(0)) {
      await cleanUpRunStripeObjects(createdRunId, "[test]");
    }

    deletedCustomers.splice(0);
    vi.restoreAllMocks();
  });

  it("deletes only the customers its own slot recorded", async () => {
    // arrange
    registerCustomerForCleanup("cus_slot_0", stripeCleanupScopeOf(runId, 0));
    registerCustomerForCleanup("cus_slot_1", stripeCleanupScopeOf(runId, 1));

    // act
    await cleanUpRecordedStripeObjects(
      stripeCleanupScopeOf(runId, 0),
      "[test]",
    );

    // assert
    expect(deletedCustomers).toEqual(["cus_slot_0"]);
  });

  it("deletes at the end of the run the customers every slot recorded", async () => {
    // arrange
    registerCustomerForCleanup("cus_slot_0", stripeCleanupScopeOf(runId, 0));
    registerCustomerForCleanup("cus_slot_1", stripeCleanupScopeOf(runId, 1));

    // act
    await cleanUpRunStripeObjects(runId, "[test]");

    // assert
    expect([...deletedCustomers].sort()).toEqual(["cus_slot_0", "cus_slot_1"]);
  });

  it("leaves another run's customers to that run", async () => {
    // arrange
    const otherRunId = uniqueRunId();
    registerCustomerForCleanup(
      "cus_other_run",
      stripeCleanupScopeOf(otherRunId, 0),
    );

    // act
    await cleanUpRunStripeObjects(runId, "[test]");

    // assert
    expect(deletedCustomers).toEqual([]);
  });
});
