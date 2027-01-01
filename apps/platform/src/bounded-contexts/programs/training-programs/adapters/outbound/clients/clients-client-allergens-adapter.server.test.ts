import { describe, expect, it, vi } from "vitest";

import type {
  ClientAllergensDto,
  ClientCoachingFacade,
} from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { ClientAllergens } from "~/bounded-contexts/programs/training-programs/domain/program";

import { ClientsClientAllergensAdapter } from "./clients-client-allergens-adapter.server";

type Translation = { answered: ClientAllergensDto; expected: ClientAllergens };

describe("ClientsClientAllergensAdapter.allergensOf", () => {
  it.each<Translation>([
    {
      answered: { clientId: "client-1", status: "not-approved" },
      expected: { status: "not-asked" },
    },
    {
      answered: { clientId: "client-1", status: "not-asked" },
      expected: { status: "not-asked" },
    },
    {
      answered: { clientId: "client-1", status: "none" },
      expected: { status: "none" },
    },
    {
      answered: {
        clientId: "client-1",
        status: "recorded",
        known: ["sesame"],
        inOwnWords: ["kiwi"],
      },
      expected: {
        status: "recorded",
        known: ["sesame"],
        inOwnWords: ["kiwi"],
      },
    },
  ])(
    "translates $answered.status to $expected.status for the client it was given, without her id",
    async ({ answered, expected }) => {
      // arrange
      const allergensOf = vi.fn<ClientCoachingFacade["allergensOf"]>(
        async () => answered,
      );
      const clientsClientAllergensAdapter = new ClientsClientAllergensAdapter({
        allergensOf,
      });

      // act
      const allergens =
        await clientsClientAllergensAdapter.allergensOf("client-1");

      // assert
      expect(allergens).toEqual(expected);
      expect(allergensOf).toHaveBeenCalledWith("client-1");
    },
  );
});
