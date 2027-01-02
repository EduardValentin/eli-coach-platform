import { useId, useRef, type ReactNode } from "react";
import { useSearchParams } from "react-router";

import { cn } from "~/shared/design-system/lib";
import {
  PortalBackLink,
  PortalPageHeader,
  PortalWidget,
} from "~/shared/design-system/portal";
import { ItemVisual } from "~/shared/design-system/primitives";
import { appUrl } from "~/shared/http/base-path";

import { cookingMethodLabelOf } from "~/bounded-contexts/programs/nutrition-library/public/cooking-methods";
import {
  recipeGlyphOf,
  recipeTintOf,
} from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import type {
  OwnRecipe as OwnRecipeContent,
  OwnRecipeView,
} from "~/bounded-contexts/programs/training-programs/public/own-recipe";
import { ownProgramNutritionPath } from "~/bounded-contexts/programs/training-programs/public/paths";

import { useArrivalFocus } from "~/bounded-contexts/programs/training-programs/ui/client/arrival-focus";
import { ProgramItemNotFound } from "~/bounded-contexts/programs/training-programs/ui/client/program-item-not-found";
import { ICON_TINT_CLASS } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/icon-tint";
import { NutritionTiles } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-tiles";
import { weekIn } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-selection";

import { recipeMeta } from "./recipe-wording";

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

export function OwnRecipe({ view }: { view: OwnRecipeView }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [searchParams] = useSearchParams();
  useArrivalFocus(heading);

  if (view.state === "not-found") {
    return (
      <ProgramItemNotFound
        pageTitle="Recipe"
        message="We couldn't find this recipe"
        heading={heading}
      />
    );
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
        <NutritionTiles kcalTone="base" macros={recipe.macros} />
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
