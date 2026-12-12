import type { PaidCoachingPort } from "./paid-coaching-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";

type SettlePaidCoachingUseCaseOptions = {
  paidCoachingPort: Pick<PaidCoachingPort, "settleRenewal">;
  programIncidentsPort: Pick<ProgramIncidentsPort, "paidCoachingNotSettled">;
};

export class SettlePaidCoachingUseCase {
  constructor(private readonly options: SettlePaidCoachingUseCaseOptions) {}

  async execute(clientId: string): Promise<void> {
    try {
      await this.options.paidCoachingPort.settleRenewal(clientId);
    } catch (error) {
      this.options.programIncidentsPort.paidCoachingNotSettled({
        clientId,
        error,
      });
    }
  }
}
