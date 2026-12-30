import type { ClientCycle } from "./cycle-phase-targets";

export type ClientCycleFacts = Omit<ClientCycle, "gender">;

export interface ClientCyclePort {
  factsOf(clientId: string): Promise<ClientCycleFacts>;
}
