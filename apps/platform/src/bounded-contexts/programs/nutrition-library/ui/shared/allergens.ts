import { ALLERGEN_NAMES } from "~/bounded-contexts/clients/client-profile/ui/shared/allergens/allergen-vocabulary";
import {
  ALLERGENS,
  type Allergen,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";

type NamesWhenBothListsMatch<Foods extends string, Clients extends string> = [
  Foods,
] extends [Clients]
  ? [Clients] extends [Foods]
    ? Readonly<Record<Foods, string>>
    : never
  : never;

// Foods keep their own allergen keys beside the client profile's. This stops
// compiling when either list has a key the other lacks.
const FOOD_ALLERGEN_NAMES: NamesWhenBothListsMatch<
  Allergen,
  keyof typeof ALLERGEN_NAMES
> = ALLERGEN_NAMES;

export function allergensText(allergens: readonly Allergen[] | null): string {
  if (allergens === null) return "Not checked";
  if (allergens.length === 0) return "None";

  return ALLERGENS.filter((allergen) => allergens.includes(allergen))
    .map((allergen) => FOOD_ALLERGEN_NAMES[allergen])
    .join(", ");
}
