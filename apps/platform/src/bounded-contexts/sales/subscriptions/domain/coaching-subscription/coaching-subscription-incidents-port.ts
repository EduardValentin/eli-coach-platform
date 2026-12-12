import type { CancellationRule, StartChoice } from "./coaching-subscription";
import type { PaymentCardEventKind } from "./payment-card";
import type { SubscriptionEventKind } from "./subscription-event";

type PaymentEventRejection =
  "call_not_found" | "call_already_paid" | "unreadable_checkout";

type SubscriptionEventOutcome =
  "recorded" | "duplicate" | "unknown-subscription";

type PaymentCardEventOutcome = "recorded" | "duplicate" | "unknown-customer";

export type RenewalStart = {
  subscriptionId: string;
  paymentSubscriptionId: string;
  firstRenewalAt: Date;
};

export interface CoachingSubscriptionIncidentsPort {
  subscriptionCancelled(incident: {
    subscriptionId: string;
    startChoice: StartChoice;
    rule: Exclude<CancellationRule, "none">;
    refundDueCents: number;
  }): void;
  subscriptionCancellationFailed(incident: {
    subscriptionId: string;
    rule: Exclude<CancellationRule, "none">;
    error: unknown;
  }): void;
  programStartedNow(incident: { subscriptionId: string }): void;
  paidPeriodStarted(incident: {
    subscriptionId: string;
    dayOne: Date;
    paidThrough: Date;
  }): void;
  renewalStarted(incident: RenewalStart): void;
  renewalStartFailed(incident: RenewalStart & { error: unknown }): void;
  renewalConfirmationNotRecorded(incident: RenewalStart): void;
  subscriptionEventReconciled(incident: {
    eventId: string;
    eventKind: SubscriptionEventKind;
    paymentReference: string;
    outcome: SubscriptionEventOutcome;
  }): void;
  refundSettled(incident: {
    subscriptionId: string;
    refundedCents: number;
  }): void;
  paymentMethodSessionOpened(incident: { subscriptionId: string }): void;
  renewalHoldApplied(incident: { paymentSubscriptionId: string }): void;
  renewalHoldFailed(incident: {
    paymentSubscriptionId: string;
    error: unknown;
  }): void;
  refundNotificationFailed(incident: { subscriptionId: string }): void;
  paymentEventRejected(incident: {
    eventId: string;
    reason: PaymentEventRejection;
  }): void;
  paymentCardEventMirrored(incident: {
    eventId: string;
    eventKind: PaymentCardEventKind;
    paymentCustomerId: string;
    outcome: PaymentCardEventOutcome;
  }): void;
  paymentCardRefreshFailed(incident: {
    paymentCustomerId: string;
    error: unknown;
  }): void;
  coachingEndNotPropagated(incident: {
    subscriptionId: string;
    clientId: string;
    endsAt: Date;
    error: unknown;
  }): void;
  coachingPeriodNotPropagated(incident: {
    subscriptionId: string;
    clientId: string;
    error: unknown;
  }): void;
}
