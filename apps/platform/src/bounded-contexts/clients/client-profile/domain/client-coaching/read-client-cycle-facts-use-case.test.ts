import { describe, expect, it } from "vitest";

import type {
  ClientOnboardingSourcePort,
  OnboardingAnswersByForm,
  OnboardingReviewsPort,
} from "../client-onboarding";
import {
  ClientProfile,
  type ClientProfilesPort,
  type CoachingFactsSnapshot,
} from "../client-profile";

import { ReadClientCycleFactsUseCase } from "./read-client-cycle-facts-use-case";

const APPROVED_AT = new Date("2026-12-15T10:00:00.000Z");

const COACHING: CoachingFactsSnapshot = {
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
  allergens: null,
};

const REPORTED_ANSWERS: OnboardingAnswersByForm = {
  "goal-availability": {},
  "safety-screening": {},
  "cycle-context": {
    cycleRegularity: "Yes, and it's regular",
    cycleLength: 29,
    lastPeriodStart: "2026-12-09",
  },
  "nutrition-lifestyle": {},
  measurements: {},
};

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

type StoredClient = {
  answers?: OnboardingAnswersByForm | null;
  approvedAt?: Date | null;
  profile?: ClientProfile | null;
};

function readClientCycleFactsUseCaseOver({
  answers = REPORTED_ANSWERS,
  approvedAt = APPROVED_AT,
  profile = profileWith(COACHING),
}: StoredClient) {
  const onboardingReviewsPort: Pick<OnboardingReviewsPort, "findByClientId"> = {
    findByClientId: async () => ({
      openedAt: APPROVED_AT,
      approvedAt,
      requests: [],
    }),
  };
  const clientOnboardingSourcePort: ClientOnboardingSourcePort = {
    findByClientId: async () => ({
      draft: null,
      submission: answers && {
        answers,
        consents: {
          specialCategoryAt: APPROVED_AT,
          disclaimerAt: APPROVED_AT,
          progressPhotosAt: null,
        },
        submittedAt: APPROVED_AT,
      },
    }),
  };
  const clientProfilesPort: Pick<ClientProfilesPort, "findByClientId"> = {
    findByClientId: async () => profile,
  };

  return new ReadClientCycleFactsUseCase({
    onboardingReviewsPort,
    clientOnboardingSourcePort,
    clientProfilesPort,
  });
}

describe("ReadClientCycleFactsUseCase", () => {
  it("answers her cycle mode, last period and cycle length once her answers are approved", async () => {
    // arrange
    const readClientCycleFactsUseCase = readClientCycleFactsUseCaseOver({});

    // act
    const facts = await readClientCycleFactsUseCase.execute("client-1");

    // assert
    expect(facts).toEqual({
      clientId: "client-1",
      cycleMode: "adapted",
      lastPeriodStart: "2026-12-09",
      cycleLengthDays: 29,
    });
  });

  it.each([
    ["while her answers are not approved", { approvedAt: null }],
    ["without a submission", { answers: null }],
  ])(
    "answers no last period or cycle length %s",
    async (_label, storedClient) => {
      // arrange
      const readClientCycleFactsUseCase =
        readClientCycleFactsUseCaseOver(storedClient);

      // act
      const facts = await readClientCycleFactsUseCase.execute("client-1");

      // assert
      expect(facts).toEqual({
        clientId: "client-1",
        cycleMode: "adapted",
        lastPeriodStart: null,
        cycleLengthDays: null,
      });
    },
  );

  it.each([
    ["a profile", { profile: null }],
    ["coaching facts in her profile", { profile: profileWith(null) }],
  ])("answers no cycle mode without %s", async (_label, storedClient) => {
    // arrange
    const readClientCycleFactsUseCase =
      readClientCycleFactsUseCaseOver(storedClient);

    // act
    const facts = await readClientCycleFactsUseCase.execute("client-1");

    // assert
    expect(facts.cycleMode).toBeNull();
  });
});
