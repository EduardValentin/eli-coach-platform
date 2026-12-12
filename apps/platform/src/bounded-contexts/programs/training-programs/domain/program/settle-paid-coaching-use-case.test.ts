import { describe, expect, it } from "vitest";

import { SettlePaidCoachingUseCase } from "./settle-paid-coaching-use-case";

const CLIENT_ID = "client-1";

function settle(settlement: () => Promise<void> = async () => undefined) {
  const settled: string[] = [];
  const reported: { clientId: string; error: unknown }[] = [];
  const settlePaidCoachingUseCase = new SettlePaidCoachingUseCase({
    paidCoachingPort: {
      settleRenewal: async (clientId) => {
        settled.push(clientId);
        await settlement();
      },
    },
    programIncidentsPort: {
      paidCoachingNotSettled: (incident) => reported.push(incident),
    },
  });

  return { settlePaidCoachingUseCase, settled, reported };
}

describe("SettlePaidCoachingUseCase", () => {
  it("asks sales to settle her renewal and reports nothing", async () => {
    // arrange
    const { settlePaidCoachingUseCase, settled, reported } = settle();

    // act
    await settlePaidCoachingUseCase.execute(CLIENT_ID);

    // assert
    expect(settled).toEqual([CLIENT_ID]);
    expect(reported).toEqual([]);
  });

  it("reports a settlement that rejects once and resolves", async () => {
    // arrange
    const failure = new Error("sales unreachable");
    const { settlePaidCoachingUseCase, reported } = settle(async () => {
      throw failure;
    });

    // act
    const settling = settlePaidCoachingUseCase.execute(CLIENT_ID);

    // assert
    await expect(settling).resolves.toBeUndefined();
    expect(reported).toEqual([{ clientId: CLIENT_ID, error: failure }]);
  });
});
