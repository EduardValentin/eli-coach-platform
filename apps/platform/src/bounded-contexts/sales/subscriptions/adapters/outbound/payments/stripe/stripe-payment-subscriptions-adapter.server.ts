import type { PaymentSubscriptionsPort } from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type Stripe from "stripe";

type StripeSubscriptionsClient = {
  subscriptions: {
    update(
      id: string,
      params: Stripe.SubscriptionUpdateParams,
    ): Promise<unknown>;
    cancel(
      id: string,
      params: Stripe.SubscriptionCancelParams,
    ): Promise<unknown>;
  };
  billingPortal: {
    sessions: {
      create(
        params: Stripe.BillingPortal.SessionCreateParams,
      ): Promise<{ url: string }>;
    };
  };
};

type StripePaymentSubscriptionsOptions = {
  portalConfigurationId?: string;
};

const MILLISECONDS_PER_SECOND = 1000;

export class StripePaymentSubscriptionsAdapter implements PaymentSubscriptionsPort {
  constructor(
    private readonly client: StripeSubscriptionsClient,
    private readonly options: StripePaymentSubscriptionsOptions = {},
  ) {}

  async holdRenewal(paymentSubscriptionId: string): Promise<void> {
    await this.client.subscriptions.update(paymentSubscriptionId, {
      pause_collection: { behavior: "void" },
    });
  }

  async startRenewals(command: {
    paymentSubscriptionId: string;
    firstRenewalAt: Date;
  }): Promise<void> {
    await this.client.subscriptions.update(command.paymentSubscriptionId, {
      pause_collection: "",
      trial_end: this.unixSecondsOf(command.firstRenewalAt),
      proration_behavior: "none",
    });
  }

  async endNow(paymentSubscriptionId: string): Promise<void> {
    await this.client.subscriptions.cancel(paymentSubscriptionId, {
      prorate: false,
      invoice_now: false,
    });
  }

  async endAt(command: {
    paymentSubscriptionId: string;
    at: Date;
  }): Promise<void> {
    await this.client.subscriptions.update(command.paymentSubscriptionId, {
      cancel_at: this.unixSecondsOf(command.at),
      proration_behavior: "none",
    });
  }

  async openPaymentMethodSession(command: {
    paymentCustomerId: string;
    returnUrl: string;
  }): Promise<{ url: string }> {
    const { portalConfigurationId } = this.options;
    const session = await this.client.billingPortal.sessions.create({
      ...(portalConfigurationId
        ? { configuration: portalConfigurationId }
        : {}),
      customer: command.paymentCustomerId,
      return_url: command.returnUrl,
      flow_data: {
        type: "payment_method_update",
        after_completion: {
          type: "redirect",
          redirect: { return_url: command.returnUrl },
        },
      },
    });

    return { url: session.url };
  }

  private unixSecondsOf(instant: Date): number {
    return Math.floor(instant.getTime() / MILLISECONDS_PER_SECOND);
  }
}
