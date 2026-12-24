import { describe, expect, it } from "vitest";

import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

import { ClientsClientTimeZoneAdapter } from "./clients-client-time-zone-adapter.server";

type ReachFacade = Pick<ClientLookupFacade, "reachOf">;

function clientLookupFacadeOver(
  reach: Awaited<ReturnType<ReachFacade["reachOf"]>>,
) {
  const asked: string[] = [];
  const clientLookupFacade: ReachFacade = {
    reachOf: async (clientId) => {
      asked.push(clientId);

      return reach;
    },
  };

  return { clientLookupFacade, asked };
}

describe("ClientsClientTimeZoneAdapter.timeZoneOf", () => {
  it("answers the zone the clients facade holds for the client", async () => {
    // arrange
    const { clientLookupFacade, asked } = clientLookupFacadeOver({
      clientId: "client-1",
      timeZone: "Europe/Bucharest",
    });
    const clientsClientTimeZoneAdapter = new ClientsClientTimeZoneAdapter(
      clientLookupFacade,
    );

    // act
    const timeZone = await clientsClientTimeZoneAdapter.timeZoneOf("client-1");

    // assert
    expect(timeZone).toBe("Europe/Bucharest");
    expect(asked).toEqual(["client-1"]);
  });

  it("answers nothing for a client the clients facade does not know", async () => {
    // arrange
    const { clientLookupFacade } = clientLookupFacadeOver(null);
    const clientsClientTimeZoneAdapter = new ClientsClientTimeZoneAdapter(
      clientLookupFacade,
    );

    // act
    const timeZone = await clientsClientTimeZoneAdapter.timeZoneOf("client-2");

    // assert
    expect(timeZone).toBeNull();
  });
});
