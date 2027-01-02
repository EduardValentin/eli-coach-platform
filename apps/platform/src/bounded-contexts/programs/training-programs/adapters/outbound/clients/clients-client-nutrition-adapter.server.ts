import type {
  ClientNutritionFacts,
  ClientNutritionPort,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";

type ClientsClientNutritionAdapterOptions = {
  clientLookupFacade: Pick<ClientLookupFacade, "identityOf">;
  clientCoachingFacade: Pick<ClientCoachingFacade, "nutritionFactsOf">;
};

export class ClientsClientNutritionAdapter implements ClientNutritionPort {
  constructor(private readonly options: ClientsClientNutritionAdapterOptions) {}

  async factsOf(clientId: string): Promise<ClientNutritionFacts> {
    const { clientLookupFacade, clientCoachingFacade } = this.options;
    const [identity, facts] = await Promise.all([
      clientLookupFacade.identityOf(clientId),
      clientCoachingFacade.nutritionFactsOf(clientId),
    ]);

    if (!identity) {
      throw new Error(`The clients context does not know client ${clientId}.`);
    }

    return {
      dateOfBirth: identity.dateOfBirth,
      weightKg: facts.weightKg,
      weightRecordedAt: facts.weightRecordedAt,
      heightCm: facts.heightCm,
      activityLevel: facts.activityLevel,
      healthFlags: facts.healthFlags,
      mealHabits: facts.mealHabits,
    };
  }
}
