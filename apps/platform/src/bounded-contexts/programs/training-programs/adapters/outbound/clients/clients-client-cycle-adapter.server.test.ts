import { describe, expect, it, vi } from "vitest";

import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";

import { ClientsClientCycleAdapter } from "./clients-client-cycle-adapter.server";

describe("ClientsClientCycleAdapter.factsOf", () => {
  it("answers only her cycle mode, last period start and cycle length, asking for the client it was given", async () => {
    // arrange
    const cycleFactsOf = vi.fn<ClientCoachingFacade["cycleFactsOf"]>(
      async (clientId) => ({
        clientId,
        cycleMode: "adapted",
        lastPeriodStart: "2026-12-08",
        cycleLengthDays: 29,
      }),
    );
    const clientsClientCycleAdapter = new ClientsClientCycleAdapter({
      cycleFactsOf,
    });

    // act
    const facts = await clientsClientCycleAdapter.factsOf("client-1");

    // assert
    expect(facts).toEqual({
      cycleMode: "adapted",
      lastPeriodStart: "2026-12-08",
      cycleLengthDays: 29,
    });
    expect(cycleFactsOf).toHaveBeenCalledWith("client-1");
  });
});
