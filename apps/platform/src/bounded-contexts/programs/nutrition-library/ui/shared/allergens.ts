import {
  ALLERGENS,
  type Allergen,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";

export const ALLERGEN_LABELS: Readonly<Record<Allergen, string>> = {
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

export const ALLERGEN_RELATED_WORDS: Readonly<
  Record<Allergen, readonly string[]>
> = {
  gluten: [
    "wheat",
    "rye",
    "barley",
    "oats",
    "spelt",
    "kamut",
    "bulgur",
    "couscous",
    "semolina",
    "seitan",
    "flour",
    "bread",
    "pasta",
  ],
  crustaceans: [
    "shrimp",
    "prawn",
    "crab",
    "lobster",
    "crayfish",
    "langoustine",
    "scampi",
    "krill",
    "shellfish",
  ],
  eggs: ["egg", "mayonnaise", "albumen", "meringue"],
  fish: ["salmon", "tuna", "cod", "anchovy", "sardine", "mackerel", "trout"],
  peanuts: ["peanut", "groundnut"],
  soy: ["soya", "soybean", "tofu", "tempeh", "edamame", "miso"],
  milk: [
    "lactose",
    "dairy",
    "cheese",
    "butter",
    "cream",
    "yogurt",
    "yoghurt",
    "whey",
    "casein",
    "ghee",
  ],
  "tree-nuts": [
    "nut",
    "almond",
    "hazelnut",
    "walnut",
    "cashew",
    "pecan",
    "pistachio",
    "macadamia",
    "brazil nut",
  ],
  celery: ["celeriac"],
  mustard: [],
  sesame: ["tahini"],
  sulphites: ["sulfites", "sulphur dioxide", "sulfur dioxide"],
  lupin: ["lupine"],
  molluscs: [
    "mussel",
    "clam",
    "oyster",
    "scallop",
    "squid",
    "calamari",
    "octopus",
    "snail",
    "shellfish",
  ],
};

export function allergensText(allergens: readonly Allergen[] | null): string {
  if (allergens === null) return "Not checked";
  if (allergens.length === 0) return "None";

  return ALLERGENS.filter((allergen) => allergens.includes(allergen))
    .map((allergen) => ALLERGEN_LABELS[allergen])
    .join(", ");
}
