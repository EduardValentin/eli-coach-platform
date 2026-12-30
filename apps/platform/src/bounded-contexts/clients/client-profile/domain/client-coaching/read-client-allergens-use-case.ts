import type { ClientAllergens, ClientProfilesPort } from "../client-profile";

type ReadClientAllergensUseCaseOptions = {
  clientProfilesPort: Pick<ClientProfilesPort, "findByClientId">;
};

export type ClientAllergensReading = { clientId: string } & (
  | { status: "not-approved" }
  | { status: "not-asked" }
  | { status: "none" }
  | ({ status: "recorded" } & ClientAllergens)
);

export class ReadClientAllergensUseCase {
  constructor(private readonly options: ReadClientAllergensUseCaseOptions) {}

  async execute(clientId: string): Promise<ClientAllergensReading> {
    const profile =
      await this.options.clientProfilesPort.findByClientId(clientId);
    const coaching = profile?.toSnapshot().coaching;

    if (!coaching) return { clientId, status: "not-approved" };
    if (!coaching.allergens) return { clientId, status: "not-asked" };

    const { known, inOwnWords } = coaching.allergens;

    return known.length === 0 && inOwnWords.length === 0
      ? { clientId, status: "none" }
      : { clientId, status: "recorded", known, inOwnWords };
  }
}
