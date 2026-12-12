export interface PaidPeriodFacade {
  startPaidPeriod(delivery: {
    clientId: string;
    dayOne: string;
  }): Promise<void>;
  settleRenewal(clientId: string): Promise<void>;
}
