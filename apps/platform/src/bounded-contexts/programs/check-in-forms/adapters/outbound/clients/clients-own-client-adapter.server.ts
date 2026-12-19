import type { OwnClientPort } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

export class ClientsOwnClientAdapter implements OwnClientPort {
  constructor(
    private readonly clientLookupFacade: Pick<
      ClientLookupFacade,
      "reachOfSubject"
    >,
  ) {}

  async clientIdOf(authSubjectId: string): Promise<string | null> {
    const reach = await this.clientLookupFacade.reachOfSubject(authSubjectId);

    return reach?.clientId ?? null;
  }
}
