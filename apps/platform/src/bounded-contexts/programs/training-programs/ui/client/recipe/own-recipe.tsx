import { SearchX } from "lucide-react";
import { useId, useRef, type ReactNode, type RefObject } from "react";
import { Link, useSearchParams } from "react-router";

import { cn } from "~/shared/design-system/lib";
import {
  EmptyState,
  PortalBackLink,
  PortalPageHeader,
  PortalWidget,
} from "~/shared/design-system/portal";
import {
  buttonVariants,
  ItemVisual,
  ValueTile,
} from "~/shared/design-system/primitives";
import { appUrl } from "~/shared/http/base-path";

import { cookingMethodLabelOf } from "~/bounded-contexts/programs/nutrition-library/public/cooking-methods";
import {
  MACRO_TILE_TONE,
  recipeGlyphOf,
  recipeTintOf,
} from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import type {
  OwnRecipe as OwnRecipeContent,
  OwnRecipeView,
} from "~/bounded-contexts/programs/training-programs/public/own-recipe";
import {
  CLIENT_PROGRAM_PATH,
  ownProgramNutritionPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";

import { useArrivalFocus } from "~/bounded-contexts/programs/training-programs/ui/client/arrival-focus";
import { ICON_TINT_CLASS } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/icon-tint";
import {
  formatCalories,
  gramsText,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";
import { weekIn } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-selection";

import { recipeMeta } from "./recipe-wording";

type ArrivalHeading = RefObject<HTMLHeadingElement | null>;

function RecipeCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const headingId = useId();

  return (
    <PortalWidget title={title} headingId={headingId}>
      {children}
    </PortalWidget>
  );
}

function RecipeVisual({
  recipe: { name, icon, photoPath },
}: {
  recipe: OwnRecipeContent;
}) {
  return (
    <div aria-hidden="true">
      <ItemVisual
        className={cn(
          "size-20 rounded-card lg:size-28",
          ICON_TINT_CLASS[recipeTintOf(icon)],
          "[&:is(img)]:bg-surface-quiet",
        )}
        icon={recipeGlyphOf(icon)}
        iconSize={40}
        name={name}
        photo={
          photoPath === null ? undefined : { src: appUrl(photoPath), alt: "" }
        }
      />
    </div>
  );
}

function MacroTiles({ macros }: Pick<OwnRecipeContent, "macros">) {
  return (
    <dl className="grid grid-cols-4 gap-2">
      <ValueTile label="kcal" tone="base" value={formatCalories(macros.kcal)} />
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

function Ingredients({ ingredients }: Pick<OwnRecipeContent, "ingredients">) {
  return (
    <RecipeCard title="Ingredients">
      <ul className="divide-y divide-border-subtle">
        {ingredients.map(({ name, grams, method }, index) => (
          <li
            key={index}
            className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
          >
            <div className="min-w-0 wrap-anywhere">
              <p className="text-base font-medium text-text-primary">{name}</p>
              <p className="text-sm text-text-secondary">
                {cookingMethodLabelOf(method)}
              </p>
            </div>
            <p className="shrink-0 text-base font-semibold whitespace-nowrap text-text-primary tabular-nums">
              {`${grams} g`}
            </p>
          </li>
        ))}
      </ul>
    </RecipeCard>
  );
}

function Method({ steps }: Pick<OwnRecipeContent, "steps">) {
  return (
    <RecipeCard title="Method">
      {steps.length === 1 ? (
        <p className="text-base wrap-anywhere text-text-primary">{steps[0]}</p>
      ) : (
        <ol className="grid list-decimal gap-4 pl-7 text-base wrap-anywhere text-text-primary marker:font-semibold marker:text-primary marker:tabular-nums">
          {steps.map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
      )}
    </RecipeCard>
  );
}

function RecipeNotFound({ heading }: { heading: ArrivalHeading }) {
  return (
    <div>
      <PortalPageHeader title="Recipe" headingRef={heading} />
      <EmptyState
        icon={SearchX}
        title="We couldn't find this recipe"
        description="It may have changed since your program was shared. Your program always has the latest."
        action={
          <Link
            to={CLIENT_PROGRAM_PATH}
            className={buttonVariants({ size: "sm" })}
          >
            Go to your program
          </Link>
        }
      />
    </div>
  );
}

export function OwnRecipe({ view }: { view: OwnRecipeView }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [searchParams] = useSearchParams();
  useArrivalFocus(heading);

  if (view.state === "not-found") {
    return <RecipeNotFound heading={heading} />;
  }

  const { recipe } = view;
  const { place, amount } = recipeMeta(recipe);
  const hasMethod = recipe.steps.length > 0;

  return (
    <div>
      <PortalBackLink
        to={ownProgramNutritionPath({
          week: weekIn(searchParams),
          day: recipe.weekday,
        })}
      >
        Program
      </PortalBackLink>
      <PortalPageHeader
        title={recipe.name}
        subtitle={
          <>
            <span className="wrap-anywhere">{place}</span> <span>{amount}</span>
          </>
        }
        visual={<RecipeVisual recipe={recipe} />}
        headingRef={heading}
      />
      <div
        className={cn("grid grid-cols-1 gap-4 lg:gap-6", {
          "max-w-reading": !hasMethod,
        })}
      >
        <MacroTiles macros={recipe.macros} />
        <div
          className={cn("grid grid-cols-1 items-start gap-4 lg:gap-6", {
            "lg:grid-cols-2": hasMethod,
          })}
        >
          <Ingredients ingredients={recipe.ingredients} />
          {hasMethod && <Method steps={recipe.steps} />}
        </div>
      </div>
    </div>
  );
}
