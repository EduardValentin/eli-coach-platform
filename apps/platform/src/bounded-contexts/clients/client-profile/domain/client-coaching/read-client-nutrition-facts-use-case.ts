import {
  reportedHealthFlags,
  type ClientOnboardingSourcePort,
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
  heightCm: number | null;
  activityLevel: CoachingFactsSnapshot["activityLevel"];
  healthFlags: ReportedHealthFlags;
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
    const coaching = profile?.toSnapshot().coaching;

    return {
      clientId,
      weightKg: latestMeasurementOf(measurements)?.weightKg ?? null,
      heightCm: coaching?.heightCm ?? null,
      activityLevel: coaching?.activityLevel ?? null,
      healthFlags:
        review.approvedAt && submission
          ? reportedHealthFlags(submission.answers)
          : NO_HEALTH_FLAGS,
    };
  }
}
