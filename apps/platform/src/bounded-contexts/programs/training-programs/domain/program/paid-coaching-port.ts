type ProgramDelivery = { clientId: string; dayOne: Date };

export interface PaidCoachingPort {
  startPaidPeriod(delivery: ProgramDelivery): Promise<void>;
  settleRenewal(clientId: string): Promise<void>;
}
