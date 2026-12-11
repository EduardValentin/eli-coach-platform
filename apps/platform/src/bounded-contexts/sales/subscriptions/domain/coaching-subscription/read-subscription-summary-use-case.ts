import type { CoachingStatus } from "./coaching-standing";
import type { ClockPort } from "../clock-port";

import type { CoachingSubscriptionSnapshot } from "./coaching-subscription";
import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";

type SubscriptionSummary = {
  subscription: CoachingSubscriptionSnapshot;
  status: CoachingStatus;
  workStartsOn: Date | null;
  renewsAt: Date | null;
  refundOutstandingCents: number | null;
};

type ReadSubscriptionSummaryUseCaseOptions = {
  clockPort: ClockPort;
  coachingSubscriptionsPort: Pick<
    CoachingSubscriptionsPort,
    "findCurrentForClient"
  >;
};

export class ReadSubscriptionSummaryUseCase {
  constructor(
    private readonly options: ReadSubscriptionSummaryUseCaseOptions,
  ) {}

  async execute(clientId: string): Promise<SubscriptionSummary | null> {
    const subscription =
      await this.options.coachingSubscriptionsPort.findCurrentForClient(
        clientId,
      );

    if (!subscription) {
      return null;
    }

    const now = this.options.clockPort.now();

    return {
      subscription: subscription.toSnapshot(),
      status: subscription.statusAt(now),
      workStartsOn: subscription.programWorkStart(),
      renewsAt: subscription.renewsAt(now),
      refundOutstandingCents: subscription.refund?.outstandingCents() ?? null,
    };
  }
}
