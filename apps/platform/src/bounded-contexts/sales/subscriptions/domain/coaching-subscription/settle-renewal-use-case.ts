import type { ClockPort } from "../clock-port";

import type { CoachingSubscription } from "./coaching-subscription";
import type {
  CoachingSubscriptionIncidentsPort,
  RenewalStart,
} from "./coaching-subscription-incidents-port";
import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";
import type { PaymentSubscriptionsPort } from "./payment-subscriptions-port";

type SettleRenewalUseCaseOptions = {
  clockPort: ClockPort;
  coachingSubscriptionsPort: Pick<
    CoachingSubscriptionsPort,
    "findCurrentForClient" | "save"
  >;
  coachingSubscriptionIncidentsPort: CoachingSubscriptionIncidentsPort;
  paymentSubscriptionsPort: Pick<PaymentSubscriptionsPort, "startRenewals">;
};

export class SettleRenewalUseCase {
  constructor(private readonly options: SettleRenewalUseCaseOptions) {}

  async execute(clientId: string): Promise<void> {
    const current = await this.awaitingConfirmationOf(clientId);

    if (!current) {
      return;
    }

    const renewal: RenewalStart = {
      subscriptionId: current.id,
      paymentSubscriptionId: current.paymentSubscriptionId,
      firstRenewalAt: current.paidThrough,
    };

    try {
      await this.options.paymentSubscriptionsPort.startRenewals({
        paymentSubscriptionId: renewal.paymentSubscriptionId,
        firstRenewalAt: renewal.firstRenewalAt,
      });
    } catch (error) {
      this.options.coachingSubscriptionIncidentsPort.renewalStartFailed({
        ...renewal,
        error,
      });
      return;
    }

    this.options.coachingSubscriptionIncidentsPort.renewalStarted(renewal);
    await this.recordConfirmation(current, renewal);
  }

  private async recordConfirmation(
    current: CoachingSubscription,
    renewal: RenewalStart,
  ): Promise<void> {
    const confirmedAt = this.options.clockPort.now();

    if ((await this.confirm(current, confirmedAt)) === "saved") {
      return;
    }

    const fresh = await this.awaitingConfirmationOf(current.clientId);

    if (!fresh) {
      return;
    }

    if ((await this.confirm(fresh, confirmedAt)) === "saved") {
      return;
    }

    this.options.coachingSubscriptionIncidentsPort.renewalConfirmationNotRecorded(
      renewal,
    );
  }

  private async awaitingConfirmationOf(
    clientId: string,
  ): Promise<CoachingSubscription | null> {
    const subscription =
      await this.options.coachingSubscriptionsPort.findCurrentForClient(
        clientId,
      );

    return subscription?.awaitsRenewalConfirmation() ? subscription : null;
  }

  private confirm(
    subscription: CoachingSubscription,
    confirmedAt: Date,
  ): Promise<"saved" | "stale"> {
    return this.options.coachingSubscriptionsPort.save({
      subscription: subscription.renewalConfirmed(confirmedAt),
      previous: subscription,
    });
  }
}
