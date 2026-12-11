import { describe, expect, it } from "vitest";

import type { PaidPeriodFacade } from "~/bounded-contexts/sales/public/paid-period-facade";

import { SalesPaidCoachingAdapter } from "./sales-paid-coaching-adapter.server";

function paidPeriodFacadeRecording() {
  const started: Parameters<PaidPeriodFacade["startPaidPeriod"]>[0][] = [];
  const settled: string[] = [];
  const paidPeriodFacade: PaidPeriodFacade = {
    startPaidPeriod: async (delivery) => {
      started.push(delivery);
    },
    settleRenewal: async (clientId) => {
      settled.push(clientId);
    },
  };

  return { paidPeriodFacade, started, settled };
}

describe("SalesPaidCoachingAdapter", () => {
  it("starts her paid period with her day 1 as an ISO instant", async () => {
    // arrange
    const { paidPeriodFacade, started } = paidPeriodFacadeRecording();
    const salesPaidCoachingAdapter = new SalesPaidCoachingAdapter(
      paidPeriodFacade,
    );

    // act
    await salesPaidCoachingAdapter.startPaidPeriod({
      clientId: "client-1",
      dayOne: new Date("2026-12-04T12:00:00.250Z"),
    });

    // assert
    expect(started).toEqual([
      { clientId: "client-1", dayOne: "2026-12-04T12:00:00.250Z" },
    ]);
  });

  it("settles the renewal of the client it was given", async () => {
    // arrange
    const { paidPeriodFacade, settled } = paidPeriodFacadeRecording();
    const salesPaidCoachingAdapter = new SalesPaidCoachingAdapter(
      paidPeriodFacade,
    );

    // act
    await salesPaidCoachingAdapter.settleRenewal("client-1");

    // assert
    expect(settled).toEqual(["client-1"]);
  });
});
