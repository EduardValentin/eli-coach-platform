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
    const answer = await this.clientCoachingFacade.allergensOf(clientId);

    switch (answer.status) {
      case "not-approved":
      case "not-asked":
        return { status: "not-asked" };
      case "none":
        return { status: "none" };
      case "recorded":
        return {
          status: "recorded",
          known: answer.known,
          inOwnWords: answer.inOwnWords,
        };
    }
  }
}
