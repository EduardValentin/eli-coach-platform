import type { ClientContactPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

export class ClientsClientContactAdapter implements ClientContactPort {
  constructor(
    private readonly clientLookupFacade: Pick<ClientLookupFacade, "identityOf">,
  ) {}

  async contactOf(
    clientId: string,
  ): Promise<{ firstName: string; email: string } | null> {
    const identity = await this.clientLookupFacade.identityOf(clientId);

    return identity && { firstName: identity.firstName, email: identity.email };
  }
}
