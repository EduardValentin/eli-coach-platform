import { Plus, X } from "lucide-react";
import { useId, useRef } from "react";

import { cn } from "~/shared/design-system/lib";
import { Button } from "~/shared/design-system/primitives";

import {
  MealFilling,
  MealPlanEditing,
  MOST_MEALS,
  type Meal,
  type MealPlan,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { counted } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import {
  SidePanelFrame,
  SidePanelTitle,
  type SidePanelPresentation,
} from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";

import { newBuilderId } from "./builder-editing";
import {
  AnnouncementRegion,
  useAnnouncement,
  useEditorAnnouncer,
} from "./editor-announcer";
import { MEAL_COLUMNS_CLASS, MealRow } from "./meal-row";
import { RemovalQuestion } from "./removal-question";
import { useMealRows } from "./use-meal-rows";
import { usePendingFocus } from "./use-pending-focus";

export const MEALS_PANEL_TITLE = "Meals & times";

const mealPlanEditing = new MealPlanEditing({ newId: newBuilderId });

type MealsPanelProps = {
  mealPlan: MealPlan;
  /** What a change to the meal plan ends elsewhere, said where she hears it. */
  changeNewsOf: (update: (current: MealPlan) => MealPlan) => string[];
  onChange: (update: (current: MealPlan) => MealPlan) => void;
  onClose: () => void;
  presentation: SidePanelPresentation;
};

function placeOf({ meals }: MealPlan, mealId: string): number {
  return meals.findIndex((meal) => meal.id === mealId);
}

export function MealsPanel({
  mealPlan,
  changeNewsOf,
  onChange,
  onClose,
  presentation,
}: MealsPanelProps) {
  const announceOnPage = useEditorAnnouncer();
  const drawerAnnouncement = useAnnouncement();
  const focusLater = usePendingFocus();
  const headingId = useId();
  const title = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  const { meals } = mealPlan;
  const isDrawer = presentation === "drawer";
  // A modal drawer hides the page's live region, so it speaks from its own while it is open.
  const announce = isDrawer ? drawerAnnouncement.announce : announceOnPage;
  const change: MealsPanelProps["onChange"] = (update) => {
    changeNewsOf(update).forEach(announce);
    onChange(update);
  };

  function timeTaker(mealId: string, time: string): Meal | undefined {
    const taker = MealPlanEditing.mealAt(mealPlan, time);

    return taker?.id === mealId ? undefined : taker;
  }

  const mealRows = useMealRows({
    rows,
    title,
    nameOf: (mealId) => meals.find((meal) => meal.id === mealId)?.name,
    timeTaker,
    onClose,
  });
  const { askedRemovalOf, controlOf } = mealRows;

  function retime(meal: Meal, time: string) {
    if (timeTaker(meal.id, time)) {
      mealRows.refuseTime(meal.id, time);

      return;
    }
    mealRows.forgetRefusedTime(meal.id);
    const retimed = MealPlanEditing.retimed(mealPlan, meal.id, time);
    const place = placeOf(retimed, meal.id);
    change((current) => MealPlanEditing.retimed(current, meal.id, time));
    mealRows.followRetimed(meal.id);
    if (place !== placeOf(mealPlan, meal.id)) {
      announce(
        `${meal.name} moved to ${time}, meal ${place + 1} of ${meals.length}`,
      );
    }
  }

  function add() {
    const { plan, added } = mealPlanEditing.withNewMeal(mealPlan);
    change(() => plan);
    focusLater(() => {
      const name = controlOf(added.id, "name");
      if (name instanceof HTMLInputElement) name.select();

      return name;
    });
    announce(`${added.name} added at ${added.time}`);
  }

  function remove(meal: Meal) {
    const place = placeOf(mealPlan, meal.id);
    const neighbour = meals[place + 1] ?? meals[place - 1];
    mealRows.dropQuestion();
    change((current) => MealPlanEditing.without(current, meal.id));
    focusLater(() =>
      controlOf(neighbour.id, meals.length > 2 ? "remove" : "name"),
    );
    announce(`${meal.name} removed`);
  }

  function askOrRemove(meal: Meal) {
    if (MealFilling.daysHolding(mealPlan, meal.id).length === 0) remove(meal);
    else mealRows.askRemoval(meal.id);
  }

  return (
    <SidePanelFrame
      {...mealRows.frame}
      headingId={headingId}
      presentation={presentation}
      width="wide"
    >
      {isDrawer && <AnnouncementRegion message={drawerAnnouncement.message} />}
      <div className="flex items-center justify-between gap-2 px-5 pt-5">
        <div className="focus:outline-none" ref={title} tabIndex={-1}>
          <SidePanelTitle
            headingId={headingId}
            presentation={presentation}
            size="display"
          >
            {MEALS_PANEL_TITLE}
          </SidePanelTitle>
        </div>
        {!isDrawer && (
          <Button
            aria-label="Close"
            className="-mr-1"
            onClick={mealRows.close}
            size="icon-sm"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        )}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-5"
        onKeyDown={mealRows.onRowsKeyDown}
        role="presentation"
      >
        <div
          aria-hidden="true"
          className={cn(MEAL_COLUMNS_CLASS, "text-sm text-text-secondary")}
        >
          <span>Meal name</span>
          <span>Time</span>
        </div>
        <ul aria-label="Meals" className="mt-2 grid gap-3" ref={rows}>
          {meals.map((meal) => (
            <li key={meal.id}>
              <MealRow
                meal={meal}
                onOpenTimes={() => mealRows.forgetRefusedTime(meal.id)}
                onRemove={
                  meals.length > 1 ? () => askOrRemove(meal) : undefined
                }
                onRemoveFocus={mealRows.onRemoveFocus}
                onRename={(name) =>
                  change((current) =>
                    MealPlanEditing.renamed(current, meal.id, name),
                  )
                }
                onRetime={(time) => retime(meal, time)}
                removalQuestion={
                  askedRemovalOf === meal.id && (
                    <RemovalQuestion
                      confirmLabel="Remove meal"
                      consequence={`The food it holds on ${counted(MealFilling.daysHolding(mealPlan, meal.id).length, "day")} is removed too.`}
                      onCancel={() => mealRows.keep(meal.id)}
                      onConfirm={() => remove(meal)}
                      question={`Remove ${meal.name}?`}
                    />
                  )
                }
                takenBy={mealRows.takenBy(meal.id)}
              />
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-center">
          {meals.length < MOST_MEALS ? (
            <Button onClick={add} size="sm" variant="ghost-brand">
              <Plus aria-hidden="true" />
              Add meal
            </Button>
          ) : (
            <p className="flex min-h-10 items-center text-center text-sm text-text-secondary">
              {`A day holds ${MOST_MEALS} meals at most.`}
            </p>
          )}
        </div>
      </div>
    </SidePanelFrame>
  );
}
