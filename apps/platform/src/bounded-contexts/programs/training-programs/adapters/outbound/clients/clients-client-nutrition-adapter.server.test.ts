import { describe, expect, it, vi } from "vitest";

import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

import { ClientsClientNutritionAdapter } from "./clients-client-nutrition-adapter.server";

const HEALTH_FLAGS = {
  chronicCondition: true,
  chronicMedication: false,
  pregnant: false,
  postpartum: true,
  breastfeeding: false,
};

function facadesOver(
  identity: Awaited<ReturnType<ClientLookupFacade["identityOf"]>>,
) {
  return {
    clientLookupFacade: {
      identityOf: vi.fn<ClientLookupFacade["identityOf"]>(async () => identity),
    },
    clientCoachingFacade: {
      nutritionFactsOf: vi.fn<ClientCoachingFacade["nutritionFactsOf"]>(
        async (clientId) => ({
          clientId,
          weightKg: 64.2,
          heightCm: null,
          activityLevel: "Lightly active",
          healthFlags: HEALTH_FLAGS,
          mealHabits: null,
        }),
      ),
    },
  };
}

describe("ClientsClientNutritionAdapter.factsOf", () => {
  it("joins her date of birth to her body facts and health flags, asking both facades for the client it was given", async () => {
    // arrange
    const facades = facadesOver({
      clientId: "client-1",
      firstName: "Ana",
      lastName: "Popescu",
      email: "ana@example.com",
      dateOfBirth: "1992-05-14",
      gender: "female",
    });
    const clientsClientNutritionAdapter = new ClientsClientNutritionAdapter(
      facades,
    );

    // act
    const facts = await clientsClientNutritionAdapter.factsOf("client-1");

    // assert
    expect(facts).toEqual({
      dateOfBirth: "1992-05-14",
      weightKg: 64.2,
      heightCm: null,
      activityLevel: "Lightly active",
      healthFlags: HEALTH_FLAGS,
    });
    expect(facades.clientLookupFacade.identityOf).toHaveBeenCalledWith(
      "client-1",
    );
    expect(facades.clientCoachingFacade.nutritionFactsOf).toHaveBeenCalledWith(
      "client-1",
    );
  });

  it("fails for a client the clients facade does not know", async () => {
    // arrange
    const clientsClientNutritionAdapter = new ClientsClientNutritionAdapter(
      facadesOver(null),
    );

    // act
    const facts = clientsClientNutritionAdapter.factsOf("client-9");

    // assert
    await expect(facts).rejects.toThrow("client-9");
  });
});
