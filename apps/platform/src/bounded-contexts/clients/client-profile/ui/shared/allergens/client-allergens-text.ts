import {
  ALLERGEN_NAMES,
  type ClientAllergens,
} from "~/bounded-contexts/clients/client-profile/domain/client-profile";

export function allergenNamesOf(
  allergens: ClientAllergens | null,
): string[] | null {
  return (
    allergens && [
      ...allergens.known.map((allergen) => ALLERGEN_NAMES[allergen]),
      ...allergens.inOwnWords,
    ]
  );
}

export function clientAllergensText(names: readonly string[] | null): string {
  if (names === null) return "Not asked yet";

  return names.length === 0 ? "No allergies" : names.join(", ");
}
