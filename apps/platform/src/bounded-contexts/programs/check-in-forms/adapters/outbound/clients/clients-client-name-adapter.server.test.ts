import { describe, expect, it } from "vitest";

import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

import { ClientsClientNameAdapter } from "./clients-client-name-adapter.server";

const CLIENT_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

function clientLookupFacadeKnowing(name: {
  firstName: string;
  lastName: string;
}): Pick<ClientLookupFacade, "identityOf"> {
  return {
    identityOf: async (clientId) =>
      clientId === CLIENT_ID
        ? {
            clientId: CLIENT_ID,
            ...name,
            email: "ana@example.com",
            dateOfBirth: "1992-05-14",
            gender: "female",
          }
        : null,
  };
}

describe("ClientsClientNameAdapter.fullNameOf", () => {
  it("answers her first and last name as one name", async () => {
    // arrange
    const clientsClientNameAdapter = new ClientsClientNameAdapter(
      clientLookupFacadeKnowing({ firstName: "Ana", lastName: "Pop" }),
    );

    // act
    const name = await clientsClientNameAdapter.fullNameOf(CLIENT_ID);

    // assert
    expect(name).toBe("Ana Pop");
  });

  it("answers a name whose control characters, line breaks and runs of spaces are each one space", async () => {
    // arrange
    const clientsClientNameAdapter = new ClientsClientNameAdapter(
      clientLookupFacadeKnowing({
        firstName: "  Ana\u0000\r\nMaria\u001b",
        lastName: "\tPop   Ionescu\u0085 ",
      }),
    );

    // act
    const name = await clientsClientNameAdapter.fullNameOf(CLIENT_ID);

    // assert
    expect(name).toBe("Ana Maria Pop Ionescu");
  });

  it("answers an empty name when her record holds none to show", async () => {
    // arrange
    const clientsClientNameAdapter = new ClientsClientNameAdapter(
      clientLookupFacadeKnowing({ firstName: " ", lastName: "\n" }),
    );

    // act
    const name = await clientsClientNameAdapter.fullNameOf(CLIENT_ID);

    // assert
    expect(name).toBe("");
  });

  it("answers no name when her record is gone", async () => {
    // arrange
    const clientsClientNameAdapter = new ClientsClientNameAdapter(
      clientLookupFacadeKnowing({ firstName: "Ana", lastName: "Pop" }),
    );

    // act
    const name = await clientsClientNameAdapter.fullNameOf(
      "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
    );

    // assert
    expect(name).toBeNull();
  });
});
