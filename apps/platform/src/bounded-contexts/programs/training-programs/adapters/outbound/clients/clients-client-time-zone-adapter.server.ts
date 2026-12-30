import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";
import type { ClientTimeZonePort } from "~/bounded-contexts/programs/training-programs/domain/program";

export class ClientsClientTimeZoneAdapter implements ClientTimeZonePort {
  constructor(
    private readonly clientLookupFacade: Pick<ClientLookupFacade, "reachOf">,
  ) {}

  async timeZoneOf(clientId: string): Promise<string | null> {
    const reach = await this.clientLookupFacade.reachOf(clientId);

    return reach?.timeZone ?? null;
  }
}
