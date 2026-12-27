import { describe, expect, it } from "vitest";

import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

import { ClientsClientContactAdapter } from "./clients-client-contact-adapter.server";

type IdentityFacade = Pick<ClientLookupFacade, "identityOf">;

const adapterOver = (
  identity: Awaited<ReturnType<IdentityFacade["identityOf"]>>,
) => new ClientsClientContactAdapter({ identityOf: async () => identity });

describe("ClientsClientContactAdapter.contactOf", () => {
  it("answers her first name and email address, and nothing else the clients facade knows of her", async () => {
    // arrange
    const clientsClientContactAdapter = adapterOver({
      clientId: "client-1",
      firstName: "Ana",
      lastName: "Popescu",
      email: "ana@example.com",
      dateOfBirth: "1992-05-14",
      gender: "female",
    });

    // act
    const contact = await clientsClientContactAdapter.contactOf("client-1");

    // assert
    expect(contact).toEqual({ firstName: "Ana", email: "ana@example.com" });
  });

  it("answers nothing for a client the clients facade does not know", async () => {
    // arrange
    const clientsClientContactAdapter = adapterOver(null);

    // act
    const contact = await clientsClientContactAdapter.contactOf("client-9");

    // assert
    expect(contact).toBeNull();
  });
});
