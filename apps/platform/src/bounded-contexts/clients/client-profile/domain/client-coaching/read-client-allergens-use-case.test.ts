import { describe, expect, it } from "vitest";

import {
  ClientProfile,
  type ClientAllergens,
  type ClientProfilesPort,
  type CoachingFactsSnapshot,
} from "../client-profile";

import { ReadClientAllergensUseCase } from "./read-client-allergens-use-case";

const APPROVED_AT = new Date("2026-12-15T10:00:00.000Z");

function coachingWith(
  allergens: ClientAllergens | null,
): CoachingFactsSnapshot {
  return {
    heightCm: 168,
    trainingDays: 3,
    sessionMinutes: 45,
    equipment: ["Dumbbells"],
    trainingPlace: "Home",
    limitations: "",
    level: "beginner",
    primaryGoal: "Build muscle",
    goalWeightKg: null,
    activityLevel: "Lightly active",
    cycleMode: "adapted",
    dietaryRestrictions: "None",
    allergens,
  };
}

function profileWith(coaching: CoachingFactsSnapshot | null): ClientProfile {
  return ClientProfile.reconstitute({
    clientId: "client-1",
    coaching,
    coachNotes: null,
    coachingSeededAt: coaching && APPROVED_AT,
    progressPhotosConsentedAt: null,
    createdAt: APPROVED_AT,
    updatedAt: APPROVED_AT,
  });
}

function readClientAllergensUseCaseOver(profile: ClientProfile | null) {
  const clientProfilesPort: Pick<ClientProfilesPort, "findByClientId"> = {
    findByClientId: async (clientId) =>
      clientId === "client-1" ? profile : null,
  };

  return new ReadClientAllergensUseCase({ clientProfilesPort });
}

describe("ReadClientAllergensUseCase", () => {
  it.each([
    ["a profile", null],
    ["coaching facts in her profile", profileWith(null)],
  ])("answers not approved without %s", async (_label, profile) => {
    // arrange
    const readClientAllergensUseCase = readClientAllergensUseCaseOver(profile);

    // act
    const allergens = await readClientAllergensUseCase.execute("client-1");

    // assert
    expect(allergens).toEqual({ clientId: "client-1", status: "not-approved" });
  });

  it("answers not asked while her allergens are unrecorded", async () => {
    // arrange
    const readClientAllergensUseCase = readClientAllergensUseCaseOver(
      profileWith(coachingWith(null)),
    );

    // act
    const allergens = await readClientAllergensUseCase.execute("client-1");

    // assert
    expect(allergens).toEqual({ clientId: "client-1", status: "not-asked" });
  });

  it("answers none when she is recorded as having no allergens", async () => {
    // arrange
    const readClientAllergensUseCase = readClientAllergensUseCaseOver(
      profileWith(coachingWith({ known: [], inOwnWords: [] })),
    );

    // act
    const allergens = await readClientAllergensUseCase.execute("client-1");

    // assert
    expect(allergens).toEqual({ clientId: "client-1", status: "none" });
  });

  it.each<[string, ClientAllergens]>([
    ["only own words", { known: [], inOwnWords: ["kiwi"] }],
    ["only listed allergens", { known: ["milk"], inOwnWords: [] }],
    ["both", { known: ["milk", "tree-nuts"], inOwnWords: ["kiwi"] }],
  ])("answers both lists when she has %s", async (_label, recorded) => {
    // arrange
    const readClientAllergensUseCase = readClientAllergensUseCaseOver(
      profileWith(coachingWith(recorded)),
    );

    // act
    const allergens = await readClientAllergensUseCase.execute("client-1");

    // assert
    expect(allergens).toEqual({
      clientId: "client-1",
      status: "recorded",
      ...recorded,
    });
  });
});
