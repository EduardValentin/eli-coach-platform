import { describe, expect, it } from "vitest";

import type {
  ClientLookupFacade,
  ClientReachDto,
} from "~/bounded-contexts/clients/public/client-lookup-facade";

import { ClientsClientMomentsAdapter } from "./clients-client-moments-adapter.server";

const CLIENT_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

function clientLookupFacadeOver(reach: ClientReachDto | null) {
  const asked: string[] = [];
  const clientLookupFacade: Pick<ClientLookupFacade, "reachOf"> = {
    reachOf: async (clientId) => {
      asked.push(clientId);

      return reach;
    },
  };

  return { clientLookupFacade, asked };
}

function readingsIn(timeZone: string, instants: readonly string[]) {
  const { clientLookupFacade } = clientLookupFacadeOver({
    clientId: CLIENT_ID,
    timeZone,
  });

  return new ClientsClientMomentsAdapter(clientLookupFacade)
    .clockOf(CLIENT_ID)
    .then((clock) =>
      instants.map((instant) => {
        const reading = clock?.read(new Date(instant));

        return reading && `${reading.day.toIsoDate()} ${reading.hour}`;
      }),
    );
}

describe("ClientsClientMomentsAdapter.clockOf", () => {
  it("reads her day and hour in the time zone on her client record", async () => {
    // act
    const readings = await readingsIn("Europe/Bucharest", [
      "2026-12-18T05:59:00.000Z",
      "2026-12-18T06:00:00.000Z",
      "2026-12-18T21:59:59.000Z",
      "2026-12-18T22:00:00.000Z",
      "2026-06-18T05:00:00.000Z",
    ]);

    // assert
    expect(readings).toEqual([
      "2026-12-18 7",
      "2026-12-18 8",
      "2026-12-18 23",
      "2026-12-19 0",
      "2026-06-18 8",
    ]);
  });

  it("reads a zone the server does not recognise as UTC", async () => {
    // act
    const readings = await readingsIn("Mars/Olympus_Mons", [
      "2026-12-18T07:59:00.000Z",
      "2026-12-18T23:30:00.000Z",
    ]);

    // assert
    expect(readings).toEqual(["2026-12-18 7", "2026-12-18 23"]);
  });

  it("asks the lookup facade for her client id and answers no clock when her record is gone", async () => {
    // arrange
    const { clientLookupFacade, asked } = clientLookupFacadeOver(null);
    const clientsClientMomentsAdapter = new ClientsClientMomentsAdapter(
      clientLookupFacade,
    );

    // act
    const clock = await clientsClientMomentsAdapter.clockOf(CLIENT_ID);

    // assert
    expect(clock).toBeNull();
    expect(asked).toEqual([CLIENT_ID]);
  });
});
