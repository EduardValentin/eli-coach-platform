import type { CoachingPeriodHandlerPort } from "./coaching-period-handler-port";
import { CoachingPeriodPropagation } from "./coaching-period-propagation";
import type { CoachingSubscriptionIncidentsPort } from "./coaching-subscription-incidents-port";
import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";

type ProgramDelivery = { clientId: string; dayOne: Date };

type PaidPeriodAttempt =
  { outcome: "done" } | { outcome: "stale"; subscriptionId: string };

type StartPaidPeriodUseCaseOptions = {
  coachingPeriods: readonly CoachingPeriodHandlerPort[];
  coachingSubscriptionIncidentsPort: CoachingSubscriptionIncidentsPort;
  coachingSubscriptionsPort: Pick<
    CoachingSubscriptionsPort,
    "findCurrentForClient" | "save"
  >;
};

const DONE: PaidPeriodAttempt = { outcome: "done" };

export class StartPaidPeriodUseCase {
  private readonly coachingPeriod: CoachingPeriodPropagation;

  constructor(private readonly options: StartPaidPeriodUseCaseOptions) {
    this.coachingPeriod = new CoachingPeriodPropagation(options);
  }

  async execute(command: ProgramDelivery): Promise<void> {
    const first = await this.attempt(command);
    const result =
      first.outcome === "stale" ? await this.attempt(command) : first;

    if (result.outcome === "stale") {
      throw new Error(
        `Coaching subscription ${result.subscriptionId} kept changing while her paid period was starting.`,
      );
    }
  }

  private async attempt(delivery: ProgramDelivery): Promise<PaidPeriodAttempt> {
    const current =
      await this.options.coachingSubscriptionsPort.findCurrentForClient(
        delivery.clientId,
      );

    if (!current) {
      return DONE;
    }

    const delivered = current.programDelivered(delivery.dayOne);

    if (delivered === current) {
      return DONE;
    }

    const saved = await this.options.coachingSubscriptionsPort.save({
      subscription: delivered,
      previous: current,
    });

    if (saved === "stale") {
      return { outcome: "stale", subscriptionId: current.id };
    }

    if (delivered.status === "active") {
      this.options.coachingSubscriptionIncidentsPort.paidPeriodStarted({
        subscriptionId: delivered.id,
        dayOne: delivery.dayOne,
        paidThrough: delivered.paidThrough,
      });
    }

    if (delivered.paidThrough.getTime() !== current.paidThrough.getTime()) {
      await this.coachingPeriod.propagatePaidThrough(delivered);
    }

    return DONE;
  }
}
