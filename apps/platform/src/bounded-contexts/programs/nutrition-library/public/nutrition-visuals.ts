import type {
  FoodIcon,
  RecipeIcon,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import {
  Apple,
  Banana,
  Bean,
  Beef,
  Cake,
  CakeSlice,
  Candy,
  Carrot,
  Cherry,
  Citrus,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Donut,
  Droplet,
  Drumstick,
  Egg,
  EggFried,
  Fish,
  Grape,
  Ham,
  IceCream,
  IceCreamBowl,
  LeafyGreen,
  Milk,
  Nut,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  Sprout,
  Utensils,
  UtensilsCrossed,
  Wheat,
  type LucideIcon,
} from "lucide-react";

type IconTint = "teal" | "amber";

type IconAppearance = { label: string; glyph: LucideIcon; tint: IconTint };

export const FOOD_ICON_APPEARANCE: Readonly<Record<FoodIcon, IconAppearance>> =
  {
    egg: { label: "Egg", glyph: Egg, tint: "teal" },
    poultry: { label: "Poultry", glyph: Drumstick, tint: "teal" },
    meat: { label: "Red meat", glyph: Beef, tint: "teal" },
    fish: { label: "Fish", glyph: Fish, tint: "teal" },
    ham: { label: "Deli / ham", glyph: Ham, tint: "teal" },
    dairy: { label: "Dairy", glyph: Milk, tint: "amber" },
    grain: { label: "Grain", glyph: Wheat, tint: "amber" },
    bread: { label: "Bread", glyph: Croissant, tint: "amber" },
    sandwich: { label: "Sandwich", glyph: Sandwich, tint: "amber" },
    "root-veg": { label: "Root veg", glyph: Carrot, tint: "teal" },
    leafy: { label: "Leafy greens", glyph: LeafyGreen, tint: "teal" },
    veg: { label: "Vegetable", glyph: Salad, tint: "teal" },
    herb: { label: "Herb / spice", glyph: Sprout, tint: "teal" },
    apple: { label: "Fruit", glyph: Apple, tint: "teal" },
    banana: { label: "Banana", glyph: Banana, tint: "teal" },
    citrus: { label: "Citrus", glyph: Citrus, tint: "teal" },
    cherry: { label: "Berry", glyph: Cherry, tint: "teal" },
    grape: { label: "Grapes", glyph: Grape, tint: "teal" },
    legume: { label: "Legume / bean", glyph: Bean, tint: "teal" },
    nut: { label: "Nut / seed", glyph: Nut, tint: "amber" },
    oil: { label: "Oil / fat", glyph: Droplet, tint: "amber" },
    chocolate: { label: "Chocolate", glyph: Cookie, tint: "amber" },
    candy: { label: "Candy", glyph: Candy, tint: "amber" },
    "ice-cream": { label: "Ice cream", glyph: IceCream, tint: "amber" },
    cake: { label: "Cake / dessert", glyph: Cake, tint: "amber" },
    soup: { label: "Soup", glyph: Soup, tint: "amber" },
    drink: { label: "Drink", glyph: Coffee, tint: "amber" },
    other: { label: "Other", glyph: Utensils, tint: "teal" },
  };

export const RECIPE_ICON_APPEARANCE: Readonly<
  Record<RecipeIcon, IconAppearance>
> = {
  soup: { label: "Soup", glyph: Soup, tint: "amber" },
  salad: { label: "Salad", glyph: Salad, tint: "teal" },
  sandwich: { label: "Sandwich", glyph: Sandwich, tint: "amber" },
  pizza: { label: "Pizza", glyph: Pizza, tint: "amber" },
  steak: { label: "Steak", glyph: Beef, tint: "teal" },
  poultry: { label: "Poultry", glyph: Drumstick, tint: "teal" },
  fish: { label: "Fish", glyph: Fish, tint: "teal" },
  eggs: { label: "Eggs", glyph: EggFried, tint: "teal" },
  pastry: { label: "Pastry", glyph: Croissant, tint: "amber" },
  pot: { label: "Stew", glyph: CookingPot, tint: "teal" },
  cake: { label: "Cake", glyph: CakeSlice, tint: "amber" },
  "ice-cream": { label: "Ice cream", glyph: IceCreamBowl, tint: "amber" },
  cookie: { label: "Cookie", glyph: Cookie, tint: "amber" },
  donut: { label: "Donut", glyph: Donut, tint: "amber" },
  coffee: { label: "Coffee", glyph: Coffee, tint: "amber" },
  smoothie: { label: "Smoothie", glyph: CupSoda, tint: "amber" },
  meal: { label: "Meal", glyph: UtensilsCrossed, tint: "teal" },
};

const FOOD_APPEARANCES: ReadonlyMap<string, IconAppearance> = new Map(
  Object.entries(FOOD_ICON_APPEARANCE),
);
const RECIPE_APPEARANCES: ReadonlyMap<string | null, IconAppearance> = new Map(
  Object.entries(RECIPE_ICON_APPEARANCE),
);
const NEUTRAL_FOOD_GLYPH = Utensils;
const NEUTRAL_RECIPE_GLYPH = UtensilsCrossed;
const NEUTRAL_TINT: IconTint = "teal";

// A placed copy keeps its icon as text and may outlive the icon in these sets.
export function foodGlyphOf(icon: string): LucideIcon {
  return FOOD_APPEARANCES.get(icon)?.glyph ?? NEUTRAL_FOOD_GLYPH;
}

export function foodTintOf(icon: string): IconTint {
  return FOOD_APPEARANCES.get(icon)?.tint ?? NEUTRAL_TINT;
}

export function recipeGlyphOf(icon: string | null): LucideIcon {
  return RECIPE_APPEARANCES.get(icon)?.glyph ?? NEUTRAL_RECIPE_GLYPH;
}

export function recipeTintOf(icon: string | null): IconTint {
  return RECIPE_APPEARANCES.get(icon)?.tint ?? NEUTRAL_TINT;
}

export const MACRO_TILE_TONE = {
  protein: "tint-red",
  carb: "tint-blue",
  fat: "tint-amber",
} as const;
