import type {
  ClientAllergens,
  ClientAllergensPort,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";

export class ClientsClientAllergensAdapter implements ClientAllergensPort {
  constructor(
    private readonly clientCoachingFacade: Pick<
      ClientCoachingFacade,
      "allergensOf"
    >,
  ) {}

  async allergensOf(clientId: string): Promise<ClientAllergens> {
    const { clientId: _clientId, ...allergens } =
      await this.clientCoachingFacade.allergensOf(clientId);

    return allergens.status === "not-approved"
      ? { status: "not-asked" }
      : allergens;
  }
}
