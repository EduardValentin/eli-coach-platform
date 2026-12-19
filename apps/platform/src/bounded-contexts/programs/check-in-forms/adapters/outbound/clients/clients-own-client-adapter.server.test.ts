import { describe, expect, it } from "vitest";

import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

import { ClientsOwnClientAdapter } from "./clients-own-client-adapter.server";

type ReachFacade = Pick<ClientLookupFacade, "reachOfSubject">;

function clientLookupFacadeOver(
  reach: Awaited<ReturnType<ReachFacade["reachOfSubject"]>>,
) {
  const asked: string[] = [];
  const clientLookupFacade: ReachFacade = {
    reachOfSubject: async (authSubjectId) => {
      asked.push(authSubjectId);

      return reach;
    },
  };

  return { clientLookupFacade, asked };
}

describe("ClientsOwnClientAdapter.clientIdOf", () => {
  it("answers the client id the clients facade holds for the signed-in subject", async () => {
    // arrange
    const { clientLookupFacade, asked } = clientLookupFacadeOver({
      clientId: "client-1",
      timeZone: "Europe/Bucharest",
    });
    const clientsOwnClientAdapter = new ClientsOwnClientAdapter(
      clientLookupFacade,
    );

    // act
    const clientId = await clientsOwnClientAdapter.clientIdOf("user_ana");

    // assert
    expect(clientId).toBe("client-1");
    expect(asked).toEqual(["user_ana"]);
  });

  it("answers nothing for a subject the clients facade does not know", async () => {
    // arrange
    const { clientLookupFacade, asked } = clientLookupFacadeOver(null);
    const clientsOwnClientAdapter = new ClientsOwnClientAdapter(
      clientLookupFacade,
    );

    // act
    const clientId = await clientsOwnClientAdapter.clientIdOf("user_coach");

    // assert
    expect(clientId).toBeNull();
    expect(asked).toEqual(["user_coach"]);
  });
});
