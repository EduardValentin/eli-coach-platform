import { describe, expect, it, vi } from "vitest";

import type {
  ClientAllergensDto,
  ClientCoachingFacade,
} from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { ClientAllergens } from "~/bounded-contexts/programs/training-programs/domain/program";

import { ClientsClientAllergensAdapter } from "./clients-client-allergens-adapter.server";

const CLIENT_ID = "client-1";

type Case = {
  case: string;
  answer: ClientAllergensDto;
  allergens: ClientAllergens;
};

const CASES: Case[] = [
  {
    case: "not asked while her answers are not approved",
    answer: { clientId: CLIENT_ID, status: "not-approved" },
    allergens: { status: "not-asked" },
  },
  {
    case: "not asked when she was not asked",
    answer: { clientId: CLIENT_ID, status: "not-asked" },
    allergens: { status: "not-asked" },
  },
  {
    case: "none when she has none",
    answer: { clientId: CLIENT_ID, status: "none" },
    allergens: { status: "none" },
  },
  {
    case: "her listed allergens and those in her own words",
    answer: {
      clientId: CLIENT_ID,
      status: "recorded",
      known: ["sesame"],
      inOwnWords: ["kiwi"],
    },
    allergens: {
      status: "recorded",
      known: ["sesame"],
      inOwnWords: ["kiwi"],
    },
  },
  {
    case: "recorded without listed allergens when all are in her own words",
    answer: {
      clientId: CLIENT_ID,
      status: "recorded",
      known: [],
      inOwnWords: ["kiwi"],
    },
    allergens: { status: "recorded", known: [], inOwnWords: ["kiwi"] },
  },
];

describe("ClientsClientAllergensAdapter.allergensOf", () => {
  it.each(CASES)(
    "answers $case, asking for the client it was given",
    async ({ answer, allergens }) => {
      // arrange
      const allergensOf = vi.fn<ClientCoachingFacade["allergensOf"]>(
        async () => answer,
      );
      const clientsClientAllergensAdapter = new ClientsClientAllergensAdapter({
        allergensOf,
      });

      // act
      const answered =
        await clientsClientAllergensAdapter.allergensOf(CLIENT_ID);

      // assert
      expect(answered).toEqual(allergens);
      expect(allergensOf).toHaveBeenCalledWith(CLIENT_ID);
    },
  );
});
