import type { ClientLookupPort } from "./client-lookup-port";
import type { ClockPort } from "../clock-port";

import type { CoachingEndHandlerPort } from "./coaching-end-handler-port";
import { CoachingEndPropagation } from "./coaching-end-propagation";
import type {
  CancellationRule,
  CoachingSubscription,
  CoachingSubscriptionSnapshot,
  ProviderInstruction,
  SubscriptionCancellation,
} from "./coaching-subscription";
import type { CoachingSubscriptionIncidentsPort } from "./coaching-subscription-incidents-port";
import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";
import type { PaymentSubscriptionsPort } from "./payment-subscriptions-port";
import type {
  RefundDueNotice,
  RefundNotificationsPort,
} from "./refund-notifications-port";
import type { SignedInSubscriptions } from "./signed-in-subscriptions";

type CancelSubscriptionResult =
  | {
      status: "cancelled";
      rule: Exclude<CancellationRule, "none">;
      subscription: CoachingSubscriptionSnapshot;
      refundDue: boolean;
    }
  | { status: "nothing_to_cancel" }
  | { status: "not_found" }
  | { status: "provider_unavailable" };

type RecordedCancellation = Extract<
  SubscriptionCancellation,
  { outcome: "cancelled" }
>;

type CancelSubscriptionUseCaseOptions = {
  clientLookupPort: Pick<ClientLookupPort, "identityOf">;
  clockPort: ClockPort;
  coachingEnds: readonly CoachingEndHandlerPort[];
  coachingSubscriptionIncidentsPort: CoachingSubscriptionIncidentsPort;
  refundNotificationsPort: RefundNotificationsPort;
  paymentSubscriptionsPort: PaymentSubscriptionsPort;
  signedInSubscriptions: Pick<SignedInSubscriptions, "currentFor">;
  coachingSubscriptionsPort: CoachingSubscriptionsPort;
};

type CancellationRecording = {
  clientId: string;
  now: Date;
  previous: CoachingSubscription;
};

export class CancelSubscriptionUseCase {
  private readonly coachingEnd: CoachingEndPropagation;

  constructor(private readonly options: CancelSubscriptionUseCaseOptions) {
    this.coachingEnd = new CoachingEndPropagation(options);
  }

  async execute(authSubjectId: string): Promise<CancelSubscriptionResult> {
    const current =
      await this.options.signedInSubscriptions.currentFor(authSubjectId);

    if (!current) {
      return { status: "not_found" };
    }

    const now = this.options.clockPort.now();
    const decision = current.cancel(now);

    if (decision.outcome === "nothing-to-cancel") {
      return { status: "nothing_to_cancel" };
    }

    const instructed = await this.instructProvider(current, decision);

    if (instructed === "failed") {
      return { status: "provider_unavailable" };
    }

    const recorded = await this.record(decision, {
      clientId: current.clientId,
      now,
      previous: current,
    });

    if (recorded === "provider-failed") {
      return { status: "provider_unavailable" };
    }

    if (recorded === "nothing-to-cancel") {
      return { status: "nothing_to_cancel" };
    }

    this.options.coachingSubscriptionIncidentsPort.subscriptionCancelled({
      subscriptionId: recorded.subscription.id,
      startChoice: recorded.subscription.startChoice,
      rule: recorded.rule,
      refundDueCents: recorded.subscription.refund?.amountCents ?? 0,
    });
    await this.coachingEnd.propagate(recorded.subscription);
    await this.notifyCoach(recorded.subscription);

    return {
      status: "cancelled",
      rule: recorded.rule,
      subscription: recorded.subscription.toSnapshot(),
      refundDue: recorded.subscription.hasRefundOutstanding(),
    };
  }

  private async instructProvider(
    subscription: CoachingSubscription,
    decision: RecordedCancellation,
  ): Promise<"instructed" | "failed"> {
    try {
      await this.sendInstruction(subscription, decision.instruction);
      return "instructed";
    } catch (error) {
      this.options.coachingSubscriptionIncidentsPort.subscriptionCancellationFailed(
        {
          subscriptionId: subscription.id,
          rule: decision.rule,
          error,
        },
      );
      return "failed";
    }
  }

  private async sendInstruction(
    subscription: CoachingSubscription,
    instruction: ProviderInstruction,
  ): Promise<void> {
    if (instruction.kind === "end-now") {
      await this.options.paymentSubscriptionsPort.endNow(
        subscription.paymentSubscriptionId,
      );
      return;
    }

    await this.options.paymentSubscriptionsPort.endAt({
      paymentSubscriptionId: subscription.paymentSubscriptionId,
      at: instruction.at,
    });
  }

  private async record(
    decision: RecordedCancellation,
    recording: CancellationRecording,
  ): Promise<RecordedCancellation | "nothing-to-cancel" | "provider-failed"> {
    const saved = await this.options.coachingSubscriptionsPort.save({
      subscription: decision.subscription,
      previous: recording.previous,
    });

    if (saved === "saved") {
      return decision;
    }

    const fresh =
      await this.options.coachingSubscriptionsPort.findCurrentForClient(
        recording.clientId,
      );

    if (!fresh) {
      return "nothing-to-cancel";
    }

    const redecided = redecide(decision, {
      fresh,
      cancelledAt: recording.now,
    });

    if (!redecided) {
      return "nothing-to-cancel";
    }

    if (
      !sameInstruction(decision.instruction, redecided.instruction) &&
      (await this.instructProvider(fresh, redecided)) === "failed"
    ) {
      return "provider-failed";
    }

    const savedAgain = await this.options.coachingSubscriptionsPort.save({
      subscription: redecided.subscription,
      previous: fresh,
    });

    if (savedAgain === "stale") {
      throw new Error(
        `Coaching subscription ${fresh.id} kept changing while it was being cancelled.`,
      );
    }

    return redecided;
  }

  private async notifyCoach(subscription: CoachingSubscription): Promise<void> {
    if (!subscription.refund || subscription.refund.amountCents === 0) {
      return;
    }

    try {
      const notice = await this.refundDueNoticeOf(subscription);

      if (!notice) {
        this.reportNotificationFailure(subscription);
        return;
      }

      const delivery =
        await this.options.refundNotificationsPort.notifyRefundDue(notice);

      if (delivery === "failed") {
        this.reportNotificationFailure(subscription);
      }
    } catch {
      this.reportNotificationFailure(subscription);
    }
  }

  private async refundDueNoticeOf(
    subscription: CoachingSubscription,
  ): Promise<RefundDueNotice | null> {
    const { refund, cancelledAt } = subscription;

    if (!refund || !cancelledAt) {
      return null;
    }

    const client = await this.options.clientLookupPort.identityOf(
      subscription.clientId,
    );

    if (!client) {
      return null;
    }

    return {
      subscriptionId: subscription.id,
      client: {
        clientId: client.clientId,
        firstName: client.firstName,
        lastName: client.lastName,
        email: client.email,
      },
      paid: {
        amountCents: subscription.amountCents,
        currency: subscription.currency,
        at: subscription.paidAt,
      },
      cancelledAt,
      refund: refund.toSnapshot(),
    };
  }

  private reportNotificationFailure(subscription: CoachingSubscription): void {
    this.options.coachingSubscriptionIncidentsPort.refundNotificationFailed({
      subscriptionId: subscription.id,
    });
  }
}

function redecide(
  decision: RecordedCancellation,
  reread: { fresh: CoachingSubscription; cancelledAt: Date },
): RecordedCancellation | null {
  const retried = reread.fresh.cancel(reread.cancelledAt);

  if (retried.outcome === "cancelled") {
    // The provider cannot undo an end it already made, so the saved end follows it.
    return decision.rule === "no-refund-ends-now"
      ? { ...decision, subscription: reread.fresh.end(reread.cancelledAt) }
      : retried;
  }

  if (decision.rule !== "full-refund") {
    return null;
  }

  const recording = reread.fresh.recordWithdrawalRefund(reread.cancelledAt);

  return recording.outcome === "recorded"
    ? { ...decision, subscription: recording.subscription }
    : null;
}

function sameInstruction(
  sent: ProviderInstruction,
  redecided: ProviderInstruction,
): boolean {
  if (sent.kind === "end-now" || redecided.kind === "end-now") {
    return sent.kind === redecided.kind;
  }

  return sent.at.getTime() === redecided.at.getTime();
}
