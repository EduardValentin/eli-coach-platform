import type {
  ClientCycleFacts,
  ClientCyclePort,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";

export class ClientsClientCycleAdapter implements ClientCyclePort {
  constructor(
    private readonly clientCoachingFacade: Pick<
      ClientCoachingFacade,
      "cycleFactsOf"
    >,
  ) {}

  async factsOf(clientId: string): Promise<ClientCycleFacts> {
    const { cycleMode, lastPeriodStart, cycleLengthDays } =
      await this.clientCoachingFacade.cycleFactsOf(clientId);

    return { cycleMode, lastPeriodStart, cycleLengthDays };
  }
}
