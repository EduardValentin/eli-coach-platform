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

type IconAppearance = { label: string; glyph: LucideIcon };

export const FOOD_ICON_APPEARANCE: Readonly<Record<FoodIcon, IconAppearance>> =
  {
    egg: { label: "Egg", glyph: Egg },
    poultry: { label: "Poultry", glyph: Drumstick },
    meat: { label: "Red meat", glyph: Beef },
    fish: { label: "Fish", glyph: Fish },
    ham: { label: "Deli / ham", glyph: Ham },
    dairy: { label: "Dairy", glyph: Milk },
    grain: { label: "Grain", glyph: Wheat },
    bread: { label: "Bread", glyph: Croissant },
    sandwich: { label: "Sandwich", glyph: Sandwich },
    "root-veg": { label: "Root veg", glyph: Carrot },
    leafy: { label: "Leafy greens", glyph: LeafyGreen },
    veg: { label: "Vegetable", glyph: Salad },
    herb: { label: "Herb / spice", glyph: Sprout },
    apple: { label: "Fruit", glyph: Apple },
    banana: { label: "Banana", glyph: Banana },
    citrus: { label: "Citrus", glyph: Citrus },
    cherry: { label: "Berry", glyph: Cherry },
    grape: { label: "Grapes", glyph: Grape },
    legume: { label: "Legume / bean", glyph: Bean },
    nut: { label: "Nut / seed", glyph: Nut },
    oil: { label: "Oil / fat", glyph: Droplet },
    chocolate: { label: "Chocolate", glyph: Cookie },
    candy: { label: "Candy", glyph: Candy },
    "ice-cream": { label: "Ice cream", glyph: IceCream },
    cake: { label: "Cake / dessert", glyph: Cake },
    soup: { label: "Soup", glyph: Soup },
    drink: { label: "Drink", glyph: Coffee },
    other: { label: "Other", glyph: Utensils },
  };

export const RECIPE_ICON_APPEARANCE: Readonly<
  Record<RecipeIcon, IconAppearance>
> = {
  soup: { label: "Soup", glyph: Soup },
  salad: { label: "Salad", glyph: Salad },
  sandwich: { label: "Sandwich", glyph: Sandwich },
  pizza: { label: "Pizza", glyph: Pizza },
  steak: { label: "Steak", glyph: Beef },
  poultry: { label: "Poultry", glyph: Drumstick },
  fish: { label: "Fish", glyph: Fish },
  eggs: { label: "Eggs", glyph: EggFried },
  pastry: { label: "Pastry", glyph: Croissant },
  pot: { label: "Stew", glyph: CookingPot },
  cake: { label: "Cake", glyph: CakeSlice },
  "ice-cream": { label: "Ice cream", glyph: IceCreamBowl },
  cookie: { label: "Cookie", glyph: Cookie },
  donut: { label: "Donut", glyph: Donut },
  coffee: { label: "Coffee", glyph: Coffee },
  smoothie: { label: "Smoothie", glyph: CupSoda },
  meal: { label: "Meal", glyph: UtensilsCrossed },
};

const NEUTRAL_RECIPE_GLYPH = UtensilsCrossed;

export function recipeGlyphOf(icon: RecipeIcon | null): LucideIcon {
  return icon === null
    ? NEUTRAL_RECIPE_GLYPH
    : RECIPE_ICON_APPEARANCE[icon].glyph;
}

export const MACRO_TILE_TONE = {
  protein: "tint-red",
  carb: "tint-blue",
  fat: "tint-amber",
} as const;
