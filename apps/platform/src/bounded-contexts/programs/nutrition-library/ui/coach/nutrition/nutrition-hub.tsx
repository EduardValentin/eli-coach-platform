import { useSearchParamsWriter } from "~/shared/design-system/lib";
import { PortalPageHeader } from "~/shared/design-system/portal";
import { Button, buttonVariants } from "~/shared/design-system/primitives";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "~/shared/design-system/tabs";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useLocation } from "react-router";

import type {
  FoodView,
  NutritionTagView,
} from "~/bounded-contexts/programs/nutrition-library/public/foods";
import {
  NEW_FOOD_PATH,
  NEW_RECIPE_PATH,
  NUTRITION_TAB_PARAM,
  NUTRITION_TABS,
  nutritionTabOf,
  type NutritionTab,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";
import type { RecipeCardView } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";
import { FoodListing } from "~/bounded-contexts/programs/nutrition-library/ui/coach/foods/food-listing";
import { RecipeListing } from "~/bounded-contexts/programs/nutrition-library/ui/coach/recipes/recipe-listing";
import { SwapGroupsDialog } from "~/bounded-contexts/programs/nutrition-library/ui/coach/swap-groups/swap-groups-dialog";

import { libraryReturnState } from "./library-address";
import { NUTRITION_LISTING_PARAMS } from "./nutrition-listing-params";

const HEADER_ACTIONS: Readonly<
  Record<NutritionTab, { label: string; to: string }>
> = {
  foods: { label: "New food", to: NEW_FOOD_PATH },
  recipes: { label: "New recipe", to: NEW_RECIPE_PATH },
};

const TAB_LABELS: Readonly<Record<NutritionTab, string>> = {
  foods: "Foods",
  recipes: "Recipes",
};

type NutritionHubProps = {
  foods: readonly FoodView[];
  tags: readonly NutritionTagView[];
  recipes: readonly RecipeCardView[];
  swapGroups: readonly SwapGroupView[];
};

function useFocusFollowingTheChosenTab() {
  const chosenTab = useRef<string | null>(null);

  const markTabChosen = (tab: string) => {
    chosenTab.current = tab;
  };

  const focusWhenChosen =
    (tab: NutritionTab) => (trigger: HTMLButtonElement | null) => {
      if (!trigger || chosenTab.current !== tab) return;
      chosenTab.current = null;
      trigger.focus();
    };

  return { focusWhenChosen, markTabChosen };
}

export function NutritionHub({
  foods,
  tags,
  recipes,
  swapGroups,
}: NutritionHubProps) {
  const { search } = useLocation();
  const { replaceSearchParams, searchParams } = useSearchParamsWriter();
  const tab = nutritionTabOf(searchParams);
  const action = HEADER_ACTIONS[tab];
  const { focusWhenChosen, markTabChosen } = useFocusFollowingTheChosenTab();
  const swapGroupsButton = useRef<HTMLButtonElement>(null);
  const [swapGroupsOpen, setSwapGroupsOpen] = useState(false);

  const chooseTab = (chosen: string) => {
    markTabChosen(chosen);
    replaceSearchParams((params) => {
      for (const param of NUTRITION_LISTING_PARAMS) {
        params.delete(param);
      }
      params.set(NUTRITION_TAB_PARAM, chosen);
    });
  };

  const tabsIn = (content: NutritionTab) => (
    <TabsList>
      {NUTRITION_TABS.map((value) => (
        <TabsTrigger
          key={value}
          ref={content === value ? focusWhenChosen(value) : undefined}
          value={value}
        >
          {TAB_LABELS[value]}
        </TabsTrigger>
      ))}
    </TabsList>
  );

  return (
    <div className="w-full">
      <PortalPageHeader
        actions={
          <>
            {tab === "foods" && (
              <Button
                onClick={() => setSwapGroupsOpen(true)}
                ref={swapGroupsButton}
                size="md"
                variant="outline"
              >
                Swap groups
              </Button>
            )}
            <Link
              className={buttonVariants({ size: "md", variant: "primary" })}
              state={libraryReturnState(search)}
              to={action.to}
            >
              <Plus aria-hidden="true" size={16} />
              {action.label}
            </Link>
          </>
        }
        subtitle="Build your food library and recipes."
        title="Nutrition"
      />

      <Tabs
        className="w-full"
        onValueChange={chooseTab}
        value={tab}
        variant="segmented"
      >
        <TabsContent value="foods">
          <FoodListing
            foods={foods}
            swapGroups={swapGroups}
            tags={tags}
            view={tabsIn("foods")}
          />
        </TabsContent>
        <TabsContent value="recipes">
          <RecipeListing
            recipes={recipes}
            tags={tags}
            view={tabsIn("recipes")}
          />
        </TabsContent>
      </Tabs>

      <SwapGroupsDialog
        foods={foods}
        onOpenChange={setSwapGroupsOpen}
        open={swapGroupsOpen}
        returnFocusTo={swapGroupsButton}
        swapGroups={swapGroups}
      />
    </div>
  );
}
