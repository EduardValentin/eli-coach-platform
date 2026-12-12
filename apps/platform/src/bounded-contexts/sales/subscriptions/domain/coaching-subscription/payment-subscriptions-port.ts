export interface PaymentSubscriptionsPort {
  holdRenewal(paymentSubscriptionId: string): Promise<void>;
  startRenewals(command: {
    paymentSubscriptionId: string;
    firstRenewalAt: Date;
  }): Promise<void>;
  endNow(paymentSubscriptionId: string): Promise<void>;
  endAt(command: { paymentSubscriptionId: string; at: Date }): Promise<void>;
  openPaymentMethodSession(command: {
    paymentCustomerId: string;
    returnUrl: string;
  }): Promise<{ url: string }>;
}
