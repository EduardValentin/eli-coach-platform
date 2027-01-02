import {
  reportedHealthFlags,
  reportedMealHabits,
  type ClientOnboardingSourcePort,
  type MealHabits,
  type OnboardingReviewsPort,
  type ReportedHealthFlags,
} from "../client-onboarding";
import type {
  ClientProfilesPort,
  CoachingFactsSnapshot,
} from "../client-profile";
import {
  latestMeasurementOf,
  type ClientMeasurementsSourcePort,
} from "../measurement";

type ReadClientNutritionFactsUseCaseOptions = {
  onboardingReviewsPort: Pick<OnboardingReviewsPort, "findByClientId">;
  clientOnboardingSourcePort: ClientOnboardingSourcePort;
  clientProfilesPort: Pick<ClientProfilesPort, "findByClientId">;
  clientMeasurementsSourcePort: ClientMeasurementsSourcePort;
};

export type ClientNutritionFacts = {
  clientId: string;
  weightKg: number | null;
  weightRecordedAt: string | null;
  heightCm: number | null;
  activityLevel: CoachingFactsSnapshot["activityLevel"];
  healthFlags: ReportedHealthFlags;
  mealHabits: MealHabits | null;
};

const NO_HEALTH_FLAGS: ReportedHealthFlags = {
  chronicCondition: false,
  chronicMedication: false,
  pregnant: false,
  postpartum: false,
  breastfeeding: false,
};

export class ReadClientNutritionFactsUseCase {
  constructor(
    private readonly options: ReadClientNutritionFactsUseCaseOptions,
  ) {}

  async execute(clientId: string): Promise<ClientNutritionFacts> {
    const [review, { submission }, profile, measurements] = await Promise.all([
      this.options.onboardingReviewsPort.findByClientId(clientId),
      this.options.clientOnboardingSourcePort.findByClientId(clientId),
      this.options.clientProfilesPort.findByClientId(clientId),
      this.options.clientMeasurementsSourcePort.listByClientId(clientId),
    ]);
    const latestMeasurement = latestMeasurementOf(measurements);
    const coaching = profile?.toSnapshot().coaching;
    const approvedAnswers = review.approvedAt ? submission?.answers : undefined;

    return {
      clientId,
      weightKg: latestMeasurement?.weightKg ?? null,
      weightRecordedAt: latestMeasurement?.recordedAt.toISOString() ?? null,
      heightCm: coaching?.heightCm ?? null,
      activityLevel: coaching?.activityLevel ?? null,
      healthFlags: approvedAnswers
        ? reportedHealthFlags(approvedAnswers)
        : NO_HEALTH_FLAGS,
      mealHabits: approvedAnswers ? reportedMealHabits(approvedAnswers) : null,
    };
  }
}
