import type { ProgramBellPort } from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";
import {
  PROGRAM_BELL_KINDS,
  programPublishedOnceKey,
} from "~/bounded-contexts/programs/training-programs/public/program-bell";

export class ClientsProgramBellAdapter implements ProgramBellPort {
  constructor(private readonly clientBellFacade: ClientBellFacade) {}

  async programPublished(
    item: Parameters<ProgramBellPort["programPublished"]>[0],
  ): Promise<void> {
    await this.clientBellFacade.record({
      clientId: item.clientId,
      kind: PROGRAM_BELL_KINDS.published,
      facts: { publication: item.publication },
      onceKey: programPublishedOnceKey(item),
      arrivedAt: item.at.toISOString(),
    });
  }
}
