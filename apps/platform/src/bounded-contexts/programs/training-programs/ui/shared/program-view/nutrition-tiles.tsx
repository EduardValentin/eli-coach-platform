import { ValueTile } from "~/shared/design-system/primitives";

import { MACRO_TILE_TONE } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import type { Macros } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { formatCalories, gramsText } from "./nutrition-wording";

type NutritionTilesProps = {
  macros: Macros;
  kcalTone: "quiet" | "base";
};

export function NutritionTiles({ macros, kcalTone }: NutritionTilesProps) {
  return (
    <dl className="grid grid-cols-4 gap-2">
      <ValueTile
        label="kcal"
        tone={kcalTone}
        value={formatCalories(macros.kcal)}
      />
      <ValueTile
        label="P"
        tone={MACRO_TILE_TONE.protein}
        value={gramsText(macros.protein)}
      />
      <ValueTile
        label="C"
        tone={MACRO_TILE_TONE.carb}
        value={gramsText(macros.carb)}
      />
      <ValueTile
        label="F"
        tone={MACRO_TILE_TONE.fat}
        value={gramsText(macros.fat)}
      />
    </dl>
  );
}
