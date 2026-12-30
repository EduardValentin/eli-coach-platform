import {
  reportedCycle,
  type ClientOnboardingSourcePort,
  type OnboardingReviewsPort,
  type ReportedCycle,
} from "../client-onboarding";
import type { ClientProfilesPort, CycleMode } from "../client-profile";

type ReadClientCycleFactsUseCaseOptions = {
  onboardingReviewsPort: Pick<OnboardingReviewsPort, "findByClientId">;
  clientOnboardingSourcePort: ClientOnboardingSourcePort;
  clientProfilesPort: Pick<ClientProfilesPort, "findByClientId">;
};

export type ClientCycleFacts = ReportedCycle & {
  clientId: string;
  cycleMode: CycleMode | null;
};

const NO_REPORTED_CYCLE: ReportedCycle = {
  lastPeriodStart: null,
  cycleLengthDays: null,
};

export class ReadClientCycleFactsUseCase {
  constructor(private readonly options: ReadClientCycleFactsUseCaseOptions) {}

  async execute(clientId: string): Promise<ClientCycleFacts> {
    const [review, { submission }, profile] = await Promise.all([
      this.options.onboardingReviewsPort.findByClientId(clientId),
      this.options.clientOnboardingSourcePort.findByClientId(clientId),
      this.options.clientProfilesPort.findByClientId(clientId),
    ]);
    const approvedAnswers = review.approvedAt ? submission?.answers : undefined;
    const { lastPeriodStart, cycleLengthDays } = approvedAnswers
      ? reportedCycle(approvedAnswers)
      : NO_REPORTED_CYCLE;

    return {
      clientId,
      cycleMode: profile?.toSnapshot().coaching?.cycleMode ?? null,
      lastPeriodStart,
      cycleLengthDays,
    };
  }
}
