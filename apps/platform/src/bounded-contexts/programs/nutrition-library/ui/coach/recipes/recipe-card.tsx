import { appUrl } from "~/shared/http/base-path";
import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import {
  cardVariants,
  ItemVisual,
  RowActionsMenu,
} from "~/shared/design-system/primitives";
import { Clock, Pencil } from "lucide-react";
import { useNavigate } from "react-router";

import type { NutritionTagView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import { recipeBuilderPath } from "~/bounded-contexts/programs/nutrition-library/public/paths";
import type { RecipeCardView } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import type { LibraryReturnState } from "~/bounded-contexts/programs/nutrition-library/ui/coach/nutrition/library-address";
import { MacroTiles } from "~/bounded-contexts/programs/nutrition-library/ui/shared/macro-tiles";
import { recipeGlyphOf } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import { TagPill } from "~/bounded-contexts/programs/nutrition-library/ui/shared/tag-pill";

type RecipeCardProps = {
  recipe: RecipeCardView;
  returnState: LibraryReturnState;
  tags: readonly NutritionTagView[];
};

export function RecipeCard({ recipe, returnState, tags }: RecipeCardProps) {
  const navigate = useNavigate();
  const recipeTags = recipe.tagIds.flatMap((tagId) =>
    tags.filter((tag) => tag.id === tagId),
  );

  return (
    <article
      aria-label={recipe.name}
      className={cn(
        cardVariants({ variant: "item" }),
        "flex flex-col overflow-hidden",
      )}
    >
      <ItemVisual
        className="h-32 w-full"
        icon={recipeGlyphOf(recipe.icon)}
        name={recipe.name}
        photo={
          recipe.photo === null
            ? undefined
            : {
                src: appUrl(recipe.photo.path),
                alt: recipe.name,
              }
        }
      />
      <div className="flex flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-medium text-text-primary">
              {recipe.name}
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-text-secondary">
              <Clock aria-hidden="true" size={12} /> {recipe.totalMinutes} min
            </span>
          </div>
          <div className="flex items-center justify-end">
            <RowActionsMenu
              actions={[
                {
                  icon: Pencil,
                  label: "Edit",
                  name: "edit",
                  onSelect: () =>
                    void navigate(recipeBuilderPath(recipe.id), {
                      state: returnState,
                    }),
                },
              ]}
              label={`Actions for ${recipe.name}`}
            />
          </div>
        </div>

        <div>
          <p className={cn("mb-1.5", EYEBROW_CLASS)}>Per recipe</p>
          <MacroTiles kcalTone="quiet" macros={recipe.macros} />
        </div>

        {recipeTags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {recipeTags.map((tag) => (
              <li key={tag.id}>
                <TagPill tag={tag} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
