import { describe, expect, it } from "vitest";

import type {
  SettleRenewalUseCase,
  StartPaidPeriodUseCase,
} from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { PaidPeriodFacadeAdapter } from "./paid-period-facade-adapter.server";

function paidPeriodFacadeAdapterOver() {
  const calls: string[] = [];
  const startedPeriods: { clientId: string; dayOne: Date }[] = [];
  const settledClientIds: string[] = [];
  const startPaidPeriodUseCase = {
    execute: async (command: { clientId: string; dayOne: Date }) => {
      calls.push("start paid period");
      startedPeriods.push(command);
    },
  } as unknown as StartPaidPeriodUseCase;
  const settleRenewalUseCase = {
    execute: async (clientId: string) => {
      calls.push("settle renewal");
      settledClientIds.push(clientId);
    },
  } as unknown as SettleRenewalUseCase;
  const unitOfWork: UnitOfWork = async (work) => {
    calls.push("open unit of work");
    const result = await work();
    calls.push("close unit of work");

    return result;
  };

  return {
    paidPeriodFacadeAdapter: new PaidPeriodFacadeAdapter({
      settleRenewalUseCase,
      startPaidPeriodUseCase,
      unitOfWork,
    }),
    calls,
    settledClientIds,
    startedPeriods,
  };
}

describe("PaidPeriodFacadeAdapter", () => {
  it("starts her paid period on day 1 read from its ISO instant, inside a unit of work", async () => {
    // arrange
    const { paidPeriodFacadeAdapter, calls, startedPeriods } =
      paidPeriodFacadeAdapterOver();

    // act
    await paidPeriodFacadeAdapter.startPaidPeriod({
      clientId: "client-1",
      dayOne: "2026-11-04T08:30:00.123Z",
    });

    // assert
    expect(startedPeriods).toEqual([
      { clientId: "client-1", dayOne: new Date("2026-11-04T08:30:00.123Z") },
    ]);
    expect(calls).toEqual([
      "open unit of work",
      "start paid period",
      "close unit of work",
    ]);
  });

  it("settles her renewal inside a unit of work", async () => {
    // arrange
    const { paidPeriodFacadeAdapter, calls, settledClientIds } =
      paidPeriodFacadeAdapterOver();

    // act
    await paidPeriodFacadeAdapter.settleRenewal("client-1");

    // assert
    expect(settledClientIds).toEqual(["client-1"]);
    expect(calls).toEqual([
      "open unit of work",
      "settle renewal",
      "close unit of work",
    ]);
  });
});
