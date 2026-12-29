import {
  ALLERGEN_NAMES,
  type Allergen,
} from "~/bounded-contexts/clients/client-profile/domain/client-profile";

export { ALLERGEN_NAMES };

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

export const UNFINISHED_ALLERGEN_PROBLEM =
  "Pick an allergen from the list, or clear this text";
