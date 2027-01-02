export type ClientAllergens =
  | { status: "not-asked" }
  | { status: "none" }
  | { status: "recorded"; known: string[]; inOwnWords: string[] };

export interface ClientAllergensPort {
  allergensOf(clientId: string): Promise<ClientAllergens>;
}
