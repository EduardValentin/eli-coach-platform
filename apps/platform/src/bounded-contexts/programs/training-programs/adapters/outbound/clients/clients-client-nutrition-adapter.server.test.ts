import { describe, expect, it, vi } from "vitest";

import type { MealHabits } from "~/bounded-contexts/programs/training-programs/domain/program";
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

const MEAL_HABITS: MealHabits = {
  mainMeals: 3,
  snacks: 1,
  firstMeal: "7-to-9",
  lastMeal: "18-to-20",
};

type Identity = Awaited<ReturnType<ClientLookupFacade["identityOf"]>>;

const ANA: Identity = {
  clientId: "client-1",
  firstName: "Ana",
  lastName: "Popescu",
  email: "ana@example.com",
  dateOfBirth: "1992-05-14",
  gender: "female",
};

function facadesOver(
  identity: Identity,
  mealHabits: MealHabits | null = MEAL_HABITS,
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
          weightRecordedAt: "2026-11-20T08:00:00.000Z",
          heightCm: null,
          activityLevel: "Lightly active",
          healthFlags: HEALTH_FLAGS,
          mealHabits,
        }),
      ),
    },
  };
}

describe("ClientsClientNutritionAdapter.factsOf", () => {
  it("joins her date of birth to her body facts, health flags and meal habits, asking both facades for the client it was given", async () => {
    // arrange
    const facades = facadesOver(ANA);
    const clientsClientNutritionAdapter = new ClientsClientNutritionAdapter(
      facades,
    );

    // act
    const facts = await clientsClientNutritionAdapter.factsOf("client-1");

    // assert
    expect(facts).toEqual({
      dateOfBirth: "1992-05-14",
      weightKg: 64.2,
      weightRecordedAt: "2026-11-20T08:00:00.000Z",
      heightCm: null,
      activityLevel: "Lightly active",
      healthFlags: HEALTH_FLAGS,
      mealHabits: MEAL_HABITS,
    });
    expect(facades.clientLookupFacade.identityOf).toHaveBeenCalledWith(
      "client-1",
    );
    expect(facades.clientCoachingFacade.nutritionFactsOf).toHaveBeenCalledWith(
      "client-1",
    );
  });

  it("passes on that she has no meal habits", async () => {
    // arrange
    const clientsClientNutritionAdapter = new ClientsClientNutritionAdapter(
      facadesOver(ANA, null),
    );

    // act
    const facts = await clientsClientNutritionAdapter.factsOf("client-1");

    // assert
    expect(facts.mealHabits).toBeNull();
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
