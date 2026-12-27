import { describe, expect, it } from "vitest";

import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

import { ClientsClientContactAdapter } from "./clients-client-contact-adapter.server";

const CLIENT_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

const ANA = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Pop",
  email: "ana@example.com",
  dateOfBirth: "1992-05-14",
  gender: "female",
} as const;

function clientLookupFacadeKnowingAna(): Pick<
  ClientLookupFacade,
  "identityOf"
> {
  return {
    identityOf: async (clientId) => (clientId === CLIENT_ID ? ANA : null),
  };
}

describe("ClientsClientContactAdapter.contactOf", () => {
  it("answers only her first name and email address", async () => {
    // arrange
    const clientsClientContactAdapter = new ClientsClientContactAdapter(
      clientLookupFacadeKnowingAna(),
    );

    // act
    const contact = await clientsClientContactAdapter.contactOf(CLIENT_ID);

    // assert
    expect(contact).toEqual({ firstName: "Ana", email: "ana@example.com" });
  });

  it("answers no contact when her record is gone", async () => {
    // arrange
    const clientsClientContactAdapter = new ClientsClientContactAdapter(
      clientLookupFacadeKnowingAna(),
    );

    // act
    const contact = await clientsClientContactAdapter.contactOf(
      "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01",
    );

    // assert
    expect(contact).toBeNull();
  });
});
