export const ALLERGENS = [
  "gluten",
  "crustaceans",
  "eggs",
  "fish",
  "peanuts",
  "soy",
  "milk",
  "tree-nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const ALLERGEN_NAMES: Readonly<Record<Allergen, string>> = {
  gluten: "Gluten",
  crustaceans: "Crustaceans",
  eggs: "Eggs",
  fish: "Fish",
  peanuts: "Peanuts",
  soy: "Soy",
  milk: "Milk",
  "tree-nuts": "Tree nuts",
  celery: "Celery",
  mustard: "Mustard",
  sesame: "Sesame",
  sulphites: "Sulphites",
  lupin: "Lupin",
  molluscs: "Molluscs",
};

export type ClientAllergens = { known: Allergen[]; inOwnWords: string[] };

function wordingOf(entry: string): string {
  return entry.trim().replace(/\s+/g, " ").toLowerCase();
}

export function clientAllergensNamed(
  entries: readonly string[],
): ClientAllergens {
  const listed = new Map(
    ALLERGENS.map((allergen) => [
      wordingOf(ALLERGEN_NAMES[allergen]),
      allergen,
    ]),
  );
  const known = new Set<Allergen>();
  const inOwnWords = new Map<string, string>();

  for (const entry of entries) {
    const wording = wordingOf(entry);
    const allergen = listed.get(wording);

    if (allergen !== undefined) known.add(allergen);
    else if (wording !== "" && !inOwnWords.has(wording))
      inOwnWords.set(wording, entry.trim());
  }

  return {
    known: ALLERGENS.filter((allergen) => known.has(allergen)),
    inOwnWords: [...inOwnWords.values()],
  };
}
