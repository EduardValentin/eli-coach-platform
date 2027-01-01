import type { ClientAllergens } from "./nutrition-warnings";

export interface ClientAllergensPort {
  allergensOf(clientId: string): Promise<ClientAllergens>;
}
