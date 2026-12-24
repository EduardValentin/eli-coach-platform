import type { ClientNamePort } from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

const NAME_UNSAFE_RUNS = /[\p{Cc}\s]+/gu;

export class ClientsClientNameAdapter implements ClientNamePort {
  constructor(
    private readonly clientLookupFacade: Pick<ClientLookupFacade, "identityOf">,
  ) {}

  async fullNameOf(clientId: string): Promise<string | null> {
    const identity = await this.clientLookupFacade.identityOf(clientId);

    return (
      identity &&
      `${identity.firstName} ${identity.lastName}`
        .replace(NAME_UNSAFE_RUNS, " ")
        .trim()
    );
  }
}
