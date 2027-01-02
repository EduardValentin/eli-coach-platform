import {
  ResponsiveSheetDialog,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import {
  Button,
  InlineProblem,
  RadioGroup,
  RadioGroupItem,
} from "~/shared/design-system/primitives";
import { ArrowRightLeft } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";

import {
  WEEKDAY_LABELS,
  type NutritionAlternative,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  AnnouncementRegion,
  useAnnouncement,
} from "~/bounded-contexts/programs/training-programs/ui/shared/announcer";
import { dayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { QUIET_INK_CLASS } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/day-layout";
import {
  ItemIcon,
  placedRecipeIdOf,
  type RecipeActions,
  type RecipeRowContext,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/day-nutrition-card";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";
import {
  nutritionOn,
  type ProgramReading,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";
import type { WeekSelection } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-selection";
import type { DatedWeekDay } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";

import {
  useRecipeSwap,
  type RecipeSwapOutcome,
  type RecipeSwapRefusal,
} from "./use-recipe-swap";

type SwapProblem = RecipeSwapRefusal | "failed";

const SWAP_PROBLEM_LINES: Record<SwapProblem, string> = {
  "day-passed": "This day has passed, so it can no longer be changed.",
  "plan-changed":
    "Your plan has changed. Close this and look at the day again.",
  "not-offered": "That recipe is no longer available. Choose another.",
  failed: "We could not save your swap. Try again.",
};

const UNDO_FAILED_LINE = "We could not undo your swap. Try again.";

/** Where a recipe's row is on the page, read from the control she pressed, so focus can go back to the row. */
type RowPlace = {
  key: string;
  row: HTMLElement | null;
  dayHeading: HTMLElement | null;
  dayTab: HTMLElement | null;
};

type Chooser = {
  place: RowPlace;
  versionNumber: number;
  day: DatedWeekDay;
  planned: { placedRecipeId: string; name: string; calories: number };
  /** The alternatives she last saw offered, shown once none is offered any more. */
  choices: NutritionAlternative[];
  chosen: NutritionAlternative;
  problem: SwapProblem | null;
};

type Undo = { place: RowPlace; line: string | null; shownOn: string };

function rowKeyOf({ item, day }: RecipeRowContext): string {
  return `${day.date.toIso()}/${placedRecipeIdOf(item)}`;
}

/** The row's control, else its recipe link, else the heading of its day, else the day's tab. */
function focusTargetOf(
  { key, row, dayHeading, dayTab }: RowPlace,
  controls: ReadonlyMap<string, HTMLElement>,
): HTMLElement | null {
  const places = [
    controls.get(key),
    row?.querySelector("a"),
    dayHeading,
    dayTab,
  ];

  return places.find((place) => place?.isConnected) ?? null;
}

/** Says a status once focus is on the place it is about: a status changed behind an open dialog is not read out. */
function sayOnceFocused(place: HTMLElement | null, say: () => void) {
  if (place) {
    place.addEventListener("focus", say, { once: true });
  } else {
    say();
  }
}

function labelOf(region: Element | null): HTMLElement | null {
  return document.getElementById(region?.getAttribute("aria-labelledby") ?? "");
}

function placeOf(key: string, control: HTMLElement): RowPlace {
  return {
    key,
    row: control.parentElement,
    dayHeading: labelOf(control.closest("[aria-labelledby]")),
    dayTab: labelOf(control.closest('[role="tabpanel"][aria-labelledby]')),
  };
}

/** The alternatives of the chooser's recipe her page offers now; none once the day reads another version or the recipe has left it. */
function offeredNow(
  reading: ProgramReading,
  { versionNumber, day, planned }: Chooser,
): NutritionAlternative[] {
  const version = nutritionOn(reading, day.date);
  if (version?.versionNumber !== versionNumber) return [];
  const recipe = version.nutrition.mealWeek[day.weekday]
    .flatMap((meal) => meal.items)
    .find(
      (item) => item.kind === "recipe" && item.id === planned.placedRecipeId,
    );

  return recipe?.kind === "recipe" ? recipe.alternatives : [];
}

function choiceDetail({ calories, minutes }: NutritionAlternative): string {
  const energy = `${formatCalories(calories)} kcal`;

  return minutes > 0 ? `${energy} · ${minutes} min` : energy;
}

function undoLineOf(outcome: RecipeSwapOutcome): string | null {
  if (outcome.status === "saved") return null;

  return outcome.status === "refused" && outcome.reason === "day-passed"
    ? SWAP_PROBLEM_LINES["day-passed"]
    : UNDO_FAILED_LINE;
}

type RowControlProps = {
  controlRef: Ref<HTMLButtonElement>;
  onPress: (control: HTMLElement) => void;
};

function SwapButton({
  recipeName,
  controlRef,
  onPress,
}: RowControlProps & { recipeName: string }) {
  return (
    <Button
      aria-label={`Swap ${recipeName}`}
      onClick={(event) => onPress(event.currentTarget)}
      ref={controlRef}
      size="icon-md"
      variant="soft-brand"
    >
      <ArrowRightLeft aria-hidden="true" />
    </Button>
  );
}

/** One undo is saved at a time: the row being saved is busy, and every other Undo waits for it. */
type UndoProgress = "ready" | "saving" | "waiting";

function UndoButton({
  alternativeName,
  progress,
  controlRef,
  onPress,
}: RowControlProps & { alternativeName: string; progress: UndoProgress }) {
  return (
    <Button
      aria-busy={progress === "saving" || undefined}
      aria-disabled={progress !== "ready" || undefined}
      className="px-2"
      onClick={(event) => {
        if (progress === "ready") onPress(event.currentTarget);
      }}
      ref={controlRef}
      size="sm"
      variant="ghost-brand"
      weight="semibold"
    >
      {"Undo "}
      <span className="sr-only">{`swap to ${alternativeName}`}</span>
    </Button>
  );
}

type ShownChooser = Chooser & {
  /** Nothing can be chosen any more; she leaves with the close control. */
  ended: boolean;
};

type RecipeSwapChooserProps = {
  chooser: ShownChooser;
  open: boolean;
  saving: boolean;
  returnFocusTo: RefObject<HTMLElement | null>;
  onChoose: (alternative: NutritionAlternative) => void;
  onConfirm: () => void;
  onClose: () => void;
};

function RecipeSwapChooser({
  chooser: { day, planned, choices, chosen, problem, ended },
  open,
  saving,
  returnFocusTo,
  onChoose,
  onConfirm,
  onClose,
}: RecipeSwapChooserProps) {
  const chosenRadio = useRef<HTMLButtonElement>(null);
  const choiceIdBase = useId();
  const title = `Swap ${planned.name}`;
  const description = `${WEEKDAY_LABELS[day.weekday]} ${dayMonthText(day.date)} only · ${formatCalories(planned.calories)} kcal`;
  const unavailable = saving || ended;

  return (
    <ResponsiveSheetDialog
      description={description}
      dismissal={saving ? "locked" : "allowed"}
      initialFocus={chosenRadio}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      open={open}
      returnFocusTo={returnFocusTo}
      sheetClose="shown"
      title={title}
      width="form"
    >
      <SheetDialogHeader description={description} title={title} />
      <SheetDialogBody endSpace="none">
        <RadioGroup
          aria-label={title}
          className="gap-0 divide-y divide-border-subtle"
          disabled={unavailable}
          onValueChange={(id) => {
            const alternative = choices.find((choice) => choice.id === id);
            if (alternative) onChoose(alternative);
          }}
          value={chosen.id}
        >
          {choices.map((alternative, index) => (
            <label
              className="flex cursor-pointer items-center gap-3 py-3.5 first:pt-0"
              htmlFor={`${choiceIdBase}-${index}`}
              key={alternative.id}
            >
              <ItemIcon item={{ ...alternative, kind: "recipe" }} />
              <span className="min-w-0 flex-1">
                <span className={cn("block wrap-anywhere", WIDGET_TITLE_CLASS)}>
                  {alternative.name}
                </span>
                <span className="block text-sm text-text-secondary tabular-nums">
                  {choiceDetail(alternative)}
                </span>
              </span>
              <RadioGroupItem
                id={`${choiceIdBase}-${index}`}
                ref={alternative.id === chosen.id ? chosenRadio : undefined}
                value={alternative.id}
              />
            </label>
          ))}
        </RadioGroup>
      </SheetDialogBody>
      <SheetDialogFooter>
        <p className={cn(QUIET_INK_CLASS, "mb-3")}>
          Your coach can see your swaps.
        </p>
        {problem && (
          <InlineProblem className="mb-3" role="alert">
            {SWAP_PROBLEM_LINES[problem]}
          </InlineProblem>
        )}
        <Button
          aria-busy={saving || undefined}
          aria-disabled={unavailable || undefined}
          className="wrap-anywhere"
          onClick={() => {
            if (!unavailable) onConfirm();
          }}
          size="md-grow"
          variant="primary"
          weight="semibold"
          width="full"
        >
          {saving ? "Saving…" : `Use ${chosen.name}`}
        </Button>
      </SheetDialogFooter>
    </ResponsiveSheetDialog>
  );
}

/** The chooser as she sees it: the alternatives her page offers now, or the last ones, locked, once the swap can no longer be made. */
function shownChooserOf(
  chooser: Chooser,
  reading: ProgramReading,
): ShownChooser {
  const offered = offeredNow(reading, chooser);
  const ended =
    chooser.problem === "day-passed" ||
    chooser.problem === "plan-changed" ||
    offered.length === 0;
  const choices = ended ? chooser.choices : offered;

  return {
    ...chooser,
    ended,
    choices,
    chosen: choices.find(({ id }) => id === chooser.chosen.id) ?? choices[0],
  };
}

type RecipeSwapping = {
  recipeActions: RecipeActions;
  /** The chooser and what is said about a swap, rendered outside the day so that no change of the day closes them. */
  chooserAndStatus: ReactNode;
};

type RecipeSwappingOptions = {
  reading: ProgramReading;
  /** The week and day she has open; what went wrong under a row is forgotten when she opens another. */
  shown: Pick<WeekSelection, "week" | "day">;
};

/** What a client may do to the recipes of her Nutrition day: swap one for an alternative her coach offers, for that date, and undo it. */
export function useRecipeSwapping({
  reading,
  shown,
}: RecipeSwappingOptions): RecipeSwapping {
  const { announce, message } = useAnnouncement();
  const controls = useRef(new Map<string, HTMLElement>());
  const chooserReturnFocus = useRef<HTMLElement | null>(null);
  const [chooser, setChooser] = useState<Chooser | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [undoSettledAt, setUndoSettledAt] = useState<RowPlace | null>(null);
  const shownOn = `${shown.week}/${shown.day}`;

  const swapping = useRecipeSwap((outcome) => {
    if (!chooser) return;
    if (outcome.status === "saved") {
      const { name } = chooser.chosen;

      chooserReturnFocus.current = focusTargetOf(
        chooser.place,
        controls.current,
      );
      sayOnceFocused(chooserReturnFocus.current, () => {
        announce(`Swapped to ${name}`);
      });
      setChooserOpen(false);
      return;
    }
    setChooser({
      ...chooser,
      problem: outcome.status === "refused" ? outcome.reason : "failed",
    });
  });

  const undoing = useRecipeSwap((outcome) => {
    if (!undo) return;
    const line = undoLineOf(outcome);
    setUndo(line === null ? null : { ...undo, line });
    if (undo.shownOn === shownOn) setUndoSettledAt({ ...undo.place });
    if (line === null) announce("Swap undone");
  });

  // An undo that is refused is handed over before the page shows what it read
  // again, so focus moves only once the row is as it will stay.
  useEffect(() => {
    if (undoSettledAt) focusTargetOf(undoSettledAt, controls.current)?.focus();
  }, [undoSettledAt]);

  if (undo && !undoing.pending && undo.shownOn !== shownOn) setUndo(null);

  function registerControl(key: string) {
    return (control: HTMLElement | null) => {
      if (!control) return;
      controls.current.set(key, control);

      return () => {
        controls.current.delete(key);
      };
    };
  }

  function openChooser(row: RecipeRowContext, control: HTMLElement) {
    const { item, day, versionNumber } = row;

    setChooser({
      place: placeOf(rowKeyOf(row), control),
      versionNumber,
      day,
      planned: {
        placedRecipeId: item.id,
        name: item.name,
        calories: item.calories,
      },
      choices: item.alternatives,
      chosen: item.alternatives[0],
      problem: null,
    });
    setChooserOpen(true);
  }

  function closeChooser({ place }: Chooser) {
    chooserReturnFocus.current = focusTargetOf(place, controls.current);
    setChooserOpen(false);
  }

  function confirmSwap({ ended: _ended, ...confirmed }: ShownChooser) {
    setChooser({ ...confirmed, problem: null });
    swapping.swap({
      versionNumber: confirmed.versionNumber,
      day: confirmed.day.date.toIso(),
      placedRecipeId: confirmed.planned.placedRecipeId,
      alternativeId: confirmed.chosen.id,
    });
  }

  function undoProgressOf(key: string): UndoProgress {
    if (!undoing.pending) return "ready";

    return undo?.place.key === key ? "saving" : "waiting";
  }

  function undoSwap(row: RecipeRowContext, control: HTMLElement) {
    if (undoing.pending) return;

    setUndo({
      place: placeOf(rowKeyOf(row), control),
      line: null,
      shownOn,
    });
    undoing.undo({
      versionNumber: row.versionNumber,
      day: row.day.date.toIso(),
      placedRecipeId: placedRecipeIdOf(row.item),
    });
  }

  const shownChooser = chooser && shownChooserOf(chooser, reading);

  const recipeActions: RecipeActions = {
    controlOf: (row) => {
      const { item, day } = row;
      if (day.date.compareTo(reading.today) < 0) return null;
      const key = rowKeyOf(row);

      if (item.swappedFrom) {
        return (
          <UndoButton
            alternativeName={item.name}
            controlRef={registerControl(key)}
            onPress={(control) => undoSwap(row, control)}
            progress={undoProgressOf(key)}
          />
        );
      }

      return item.alternatives.length > 0 ? (
        <SwapButton
          controlRef={registerControl(key)}
          onPress={(control) => openChooser(row, control)}
          recipeName={item.name}
        />
      ) : null;
    },
    problemOf: (row) =>
      undo?.line && undo.place.key === rowKeyOf(row) ? (
        <InlineProblem role="alert">{undo.line}</InlineProblem>
      ) : null,
  };

  return {
    recipeActions,
    chooserAndStatus: (
      <>
        {chooser && shownChooser && (
          <RecipeSwapChooser
            chooser={shownChooser}
            onChoose={(chosen) => setChooser({ ...chooser, chosen })}
            onClose={() => closeChooser(shownChooser)}
            onConfirm={() => confirmSwap(shownChooser)}
            open={chooserOpen}
            returnFocusTo={chooserReturnFocus}
            saving={swapping.pending}
          />
        )}
        <AnnouncementRegion message={message} />
      </>
    ),
  };
}
