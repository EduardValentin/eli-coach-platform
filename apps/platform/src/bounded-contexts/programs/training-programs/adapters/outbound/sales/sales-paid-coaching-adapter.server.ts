import type { PaidCoachingPort } from "~/bounded-contexts/programs/training-programs/domain/program";
import type { PaidPeriodFacade } from "~/bounded-contexts/sales/public/paid-period-facade";

export class SalesPaidCoachingAdapter implements PaidCoachingPort {
  constructor(private readonly paidPeriodFacade: PaidPeriodFacade) {}

  startPaidPeriod({
    clientId,
    dayOne,
  }: Parameters<PaidCoachingPort["startPaidPeriod"]>[0]): Promise<void> {
    return this.paidPeriodFacade.startPaidPeriod({
      clientId,
      dayOne: dayOne.toISOString(),
    });
  }

  settleRenewal(clientId: string): Promise<void> {
    return this.paidPeriodFacade.settleRenewal(clientId);
  }
}
