import { Plus, X } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";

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
import { usePendingFocus } from "./use-pending-focus";

export const MEALS_PANEL_TITLE = "Meals & times";

const mealPlanEditing = new MealPlanEditing({ newId: newBuilderId });

const CONTROL_SELECTORS = {
  name: "input",
  time: '[role="combobox"]',
  remove: 'button:not([role="combobox"])',
  removalQuestion: '[role="group"]',
  cancelRemoval: "[data-cancel-removal]",
};

type MealsPanelProps = {
  mealPlan: MealPlan;
  /** What a change to the meal plan ends elsewhere, said where she hears it. */
  changeNewsOf: (update: (current: MealPlan) => MealPlan) => string[];
  onChange: (update: (current: MealPlan) => MealPlan) => void;
  onClose: () => void;
  presentation: SidePanelPresentation;
};

type RefusedTime = { mealId: string; time: string };
type AskedRemoval = { mealId: string };

function placeOf({ meals }: MealPlan, mealId: string): number {
  return meals.findIndex((meal) => meal.id === mealId);
}

type MealRemovalQuestionProps = {
  meal: Meal;
  daysLosingFood: number;
  onConfirm: () => void;
  onCancel: () => void;
};

function MealRemovalQuestion({
  meal,
  daysLosingFood,
  onConfirm,
  onCancel,
}: MealRemovalQuestionProps) {
  const questionId = useId();
  const consequenceId = useId();

  return (
    <div
      aria-describedby={consequenceId}
      aria-labelledby={questionId}
      className="rounded-control border border-border-default bg-surface-quiet p-4"
      role="group"
    >
      <p
        className="text-sm font-semibold wrap-anywhere text-text-primary"
        id={questionId}
      >
        {`Remove ${meal.name}?`}
      </p>
      <p className="mt-1 text-sm text-text-secondary" id={consequenceId}>
        {`The food it holds on ${counted(daysLosingFood, "day")} is removed too.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          onClick={onConfirm}
          size="sm"
          variant="destructive"
          width="full-below-sm"
        >
          Remove meal
        </Button>
        <Button
          data-cancel-removal
          onClick={onCancel}
          size="sm"
          variant="outline"
          width="full-below-sm"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function MealsPanel({
  mealPlan,
  changeNewsOf,
  onChange,
  onClose,
  presentation,
}: MealsPanelProps) {
  const [refusedTime, setRefusedTime] = useState<RefusedTime | null>(null);
  const [askedRemoval, setAskedRemoval] = useState<AskedRemoval | null>(null);
  const announceOnPage = useEditorAnnouncer();
  const drawerAnnouncement = useAnnouncement();
  const focusLater = usePendingFocus();
  const headingId = useId();
  const title = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLUListElement>(null);
  const returningToRemove = useRef(false);
  const { meals } = mealPlan;
  const isDrawer = presentation === "drawer";
  // A modal drawer hides the page's live region, so it speaks from its own while it is open.
  const announce = isDrawer ? drawerAnnouncement.announce : announceOnPage;
  const change: MealsPanelProps["onChange"] = (update) => {
    changeNewsOf(update).forEach(announce);
    onChange(update);
  };
  const refusedTimeTakenBy =
    refusedTime && MealPlanEditing.mealAt(mealPlan, refusedTime.time);
  if (refusedTime && !refusedTimeTakenBy) setRefusedTime(null);

  function controlOf(mealId: string, control: keyof typeof CONTROL_SELECTORS) {
    return rows.current?.querySelector<HTMLElement>(
      `[data-meal-id="${mealId}"] ${CONTROL_SELECTORS[control]}`,
    );
  }

  // An open time list gives the focus back by itself once it has closed; taking it sooner lets the Enter that chose the time open the list again.
  function followRetimed(mealId: string) {
    const listIsClosed = document.activeElement === controlOf(mealId, "time");
    focusLater(() => {
      const time = controlOf(mealId, "time");
      time?.scrollIntoView({ block: "nearest" });

      return listIsClosed ? time : null;
    });
  }

  function forgetRefusedTime(mealId: string) {
    if (refusedTime?.mealId === mealId) setRefusedTime(null);
  }

  function retime(meal: Meal, time: string) {
    const taker = MealPlanEditing.mealAt(mealPlan, time);
    if (taker && taker.id !== meal.id) {
      setRefusedTime({ mealId: meal.id, time });

      return;
    }
    forgetRefusedTime(meal.id);
    const retimed = MealPlanEditing.retimed(mealPlan, meal.id, time);
    const place = placeOf(retimed, meal.id);
    change((current) => MealPlanEditing.retimed(current, meal.id, time));
    followRetimed(meal.id);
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
    setAskedRemoval(null);
    change((current) => MealPlanEditing.without(current, meal.id));
    focusLater(() =>
      controlOf(neighbour.id, meals.length > 2 ? "remove" : "name"),
    );
    announce(`${meal.name} removed`);
  }

  function askOrRemove(meal: Meal) {
    if (MealFilling.daysHolding(mealPlan, meal.id).length === 0) {
      remove(meal);

      return;
    }
    setAskedRemoval({ mealId: meal.id });
    focusLater(() => {
      controlOf(meal.id, "removalQuestion")?.scrollIntoView({
        block: "nearest",
      });

      return controlOf(meal.id, "cancelRemoval");
    });
  }

  function keepMeal({ mealId }: AskedRemoval) {
    setAskedRemoval(null);
    focusLater(() => {
      returningToRemove.current = true;
      const button = controlOf(mealId, "remove");
      button?.focus();
      returningToRemove.current = false;

      return button;
    });
  }

  // The button's hint opens on focus and would take the Escape meant for the drawer.
  function keepHintClosedOnReturn(event: FocusEvent<HTMLButtonElement>) {
    if (returningToRemove.current) event.preventDefault();
  }

  // A press on the drawer's backdrop closes it before the field loses focus, which is what saves a name.
  function close() {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && rows.current?.contains(focused)) {
      focused.blur();
    }
    onClose();
  }

  function isHalfTypedName(field: EventTarget | null): boolean {
    if (!(field instanceof HTMLInputElement)) return false;
    const mealId = field.closest<HTMLElement>("[data-meal-id]")?.dataset.mealId;
    const meal = meals.find((other) => other.id === mealId);

    return meal !== undefined && field.value !== meal.name;
  }

  function keepDrawerOpenForUnfinishedWork(event: globalThis.KeyboardEvent) {
    if (isHalfTypedName(event.target)) {
      event.preventDefault();
    } else if (askedRemoval) {
      event.preventDefault();
      keepMeal(askedRemoval);
    }
  }

  // The drawer and an open time list answer Escape first and mark it handled.
  function closeQuestionOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (askedRemoval && !isHalfTypedName(event.target)) keepMeal(askedRemoval);
  }

  return (
    <SidePanelFrame
      headingId={headingId}
      onClose={close}
      onDrawerEscapeKeyDown={keepDrawerOpenForUnfinishedWork}
      onDrawerOpenAutoFocus={(event) => {
        event.preventDefault();
        title.current?.focus();
      }}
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
            onClick={close}
            size="icon-sm"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        )}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-5"
        onKeyDown={closeQuestionOnEscape}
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
            <MealRow
              key={meal.id}
              meal={meal}
              onOpenTimes={() => forgetRefusedTime(meal.id)}
              onRemove={meals.length > 1 ? () => askOrRemove(meal) : undefined}
              onRemoveFocus={keepHintClosedOnReturn}
              onRename={(name) =>
                change((current) =>
                  MealPlanEditing.renamed(current, meal.id, name),
                )
              }
              onRetime={(time) => retime(meal, time)}
              removalQuestion={
                askedRemoval?.mealId === meal.id && (
                  <MealRemovalQuestion
                    daysLosingFood={
                      MealFilling.daysHolding(mealPlan, meal.id).length
                    }
                    meal={meal}
                    onCancel={() => keepMeal(askedRemoval)}
                    onConfirm={() => remove(meal)}
                  />
                )
              }
              takenBy={
                refusedTime?.mealId === meal.id
                  ? (refusedTimeTakenBy ?? undefined)
                  : undefined
              }
            />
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
