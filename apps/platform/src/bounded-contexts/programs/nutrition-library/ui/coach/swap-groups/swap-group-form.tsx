import {
  MAX_SWAP_GROUP_NAME_LENGTH,
  SwapGroupDraft,
  type SwapGroupDraftProblems,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import {
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
  type ResponsiveSheetDialog,
} from "~/shared/design-system/layout";
import { cn, toggled, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import {
  Alert,
  Button,
  FieldError,
  FieldLayout,
  Input,
  SearchField,
} from "~/shared/design-system/primitives";
import { toast } from "~/shared/design-system/toast";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";

import type { FoodView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

import { SwapGroupFoodRow } from "./swap-group-food-row";
import { swapGroupNamesByFoodId } from "./swap-group-names";
import {
  useSwapGroupSave,
  type SwapGroupSaveOutcome,
} from "./use-swap-group-save";

type Dismissal = NonNullable<
  ComponentProps<typeof ResponsiveSheetDialog>["dismissal"]
>;

type NameProblem = NonNullable<SwapGroupDraftProblems["name"]>;

type SaveFailure = "failed" | "not-found";

const NAME_PROBLEM_COPY: Readonly<Record<NameProblem, string>> = {
  missing: "Give the group a name",
  "too-long": `Keep the name to ${MAX_SWAP_GROUP_NAME_LENGTH} characters`,
  taken: "A swap group with this name already exists",
};

const FOOD_GONE =
  "A food you chose is no longer in your library. Check your foods and save again.";

const SAVE_FAILURE_COPY: Readonly<Record<SaveFailure, string>> = {
  failed: "We couldn't save the swap group. Try again in a moment.",
  "not-found": "This swap group no longer exists.",
};

type SwapGroupFormProps = {
  swapGroup: SwapGroupView | null;
  foods: readonly FoodView[];
  swapGroups: readonly SwapGroupView[];
  groupNameRef: RefObject<HTMLInputElement | null>;
  onCancel: () => void;
  onSaved: (swapGroupId: string) => void;
  onDismissalChange: (dismissal: Dismissal) => void;
};

function keepEnterFromSaving(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === "Enter") event.preventDefault();
}

export function SwapGroupForm({
  swapGroup,
  foods,
  swapGroups,
  groupNameRef,
  onCancel,
  onSaved,
  onDismissalChange,
}: SwapGroupFormProps) {
  const foodsHeadingId = useId();
  const foodGoneId = useId();
  const foodsHeading = useRef<HTMLHeadingElement>(null);
  const [name, setName] = useState(swapGroup?.name ?? "");
  const [chosenFoodIds, setChosenFoodIds] = useState<readonly string[]>(
    swapGroup?.foodIds ?? [],
  );
  const [query, setQuery] = useState("");
  const [nameProblem, setNameProblem] = useState<NameProblem | null>(null);
  const [foodGone, setFoodGone] = useState(false);
  const [failure, setFailure] = useState<SaveFailure | null>(null);

  const otherSwapGroups = swapGroups.filter(({ id }) => id !== swapGroup?.id);
  const otherSwapGroupNames = swapGroupNamesByFoodId(otherSwapGroups);
  const ownFoodIds = swapGroup?.foodIds ?? [];
  const listedFoods = [
    ...foods.filter(({ id }) => ownFoodIds.includes(id)),
    ...foods.filter(({ id }) => !ownFoodIds.includes(id)),
  ];
  const wanted = query.trim().toLowerCase();
  const shownFoods = listedFoods.filter((food) =>
    food.name.toLowerCase().includes(wanted),
  );

  const draftNamed = (typedName: string) => {
    const activeFoodIds = foods.map(({ id }) => id);

    return SwapGroupDraft.from(
      {
        name: typedName,
        foodIds: activeFoodIds.filter((id) => chosenFoodIds.includes(id)),
      },
      {
        otherNames: otherSwapGroups.map((other) => other.name),
        activeFoodIds,
      },
    );
  };

  const showProblems = (problems: SwapGroupDraftProblems) => {
    setNameProblem(problems.name ?? null);
    setFoodGone(problems.foodIds === "unknown");

    if (problems.name) {
      groupNameRef.current?.focus();
    } else if (problems.foodIds) {
      foodsHeading.current?.focus();
    }
  };

  const settle = (outcome: SwapGroupSaveOutcome) => {
    switch (outcome.status) {
      case "saved":
        toast.success(swapGroup ? "Swap group updated" : "Swap group created");
        onSaved(outcome.swapGroupId);
        return;
      case "refused":
        if (outcome.problems.name || outcome.problems.foodIds) {
          showProblems(outcome.problems);
        } else {
          setFailure("failed");
        }
        return;
      case "not-found":
      case "failed":
        setFailure(outcome.status);
    }
  };

  const { save, saving } = useSwapGroupSave(settle);

  useEffect(() => {
    onDismissalChange(saving ? "locked" : "allowed");

    return () => onDismissalChange("allowed");
  }, [saving, onDismissalChange]);

  const changeName = (typedName: string) => {
    setName(typedName);

    if (nameProblem) {
      const checked = draftNamed(typedName);
      setNameProblem(
        checked.status === "invalid" ? (checked.problems.name ?? null) : null,
      );
    }
  };

  const toggleFood = (foodId: string) => {
    setChosenFoodIds(toggled(chosenFoodIds, foodId));
    setFoodGone(false);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    setFailure(null);
    const checked = draftNamed(name);

    if (checked.status === "invalid") {
      showProblems(checked.problems);
      return;
    }

    showProblems({});
    save(swapGroup?.id ?? null, checked.draft.toSnapshot());
  };

  return (
    <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={submit}>
      <SheetDialogBody>
        <div className="grid grid-cols-1 gap-6">
          <FieldLayout
            error={nameProblem ? NAME_PROBLEM_COPY[nameProblem] : undefined}
            label="Group name"
          >
            {(controlAttributes) => (
              <Input
                {...controlAttributes}
                autoComplete="off"
                onChange={(event) => changeName(event.target.value)}
                readOnly={saving}
                ref={groupNameRef}
                value={name}
              />
            )}
          </FieldLayout>

          {foods.length > 0 && (
            <SearchField
              aria-label="Find a food"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={keepEnterFromSaving}
              placeholder="Find a food"
              readOnly={saving}
              value={query}
            />
          )}

          <div className="grid grid-cols-1 gap-2">
            <h3
              aria-describedby={foodGone ? foodGoneId : undefined}
              className={cn(WIDGET_TITLE_CLASS, "outline-none")}
              id={foodsHeadingId}
              ref={foodsHeading}
              tabIndex={-1}
            >
              Foods
            </h3>
            <FieldError
              id={foodGoneId}
              message={foodGone ? FOOD_GONE : undefined}
            />
            {foods.length === 0 ? (
              <EmptyState
                density="compact"
                description="Foods you add appear here."
                title="No foods yet"
              />
            ) : (
              <div className="min-h-80">
                {shownFoods.length > 0 && (
                  <ul
                    aria-labelledby={foodsHeadingId}
                    className="divide-y divide-border-subtle border-b border-border-subtle"
                  >
                    {shownFoods.map((food) => (
                      <SwapGroupFoodRow
                        checked={chosenFoodIds.includes(food.id)}
                        disabled={saving}
                        food={food}
                        key={food.id}
                        onToggle={() => toggleFood(food.id)}
                        otherSwapGroupName={otherSwapGroupNames.get(food.id)}
                      />
                    ))}
                  </ul>
                )}
                <div role="status">
                  {shownFoods.length === 0 && (
                    <p className="text-sm text-text-secondary">
                      No foods match your search
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </SheetDialogBody>

      <SheetDialogFooter>
        {failure && (
          <Alert className="mb-3">{SAVE_FAILURE_COPY[failure]}</Alert>
        )}
        <SheetDialogActions>
          <Button
            // Disabling the pressed button would drop keyboard focus out of the dialog.
            aria-busy={saving || undefined}
            aria-disabled={saving || undefined}
            size="md"
            type="submit"
            variant="primary"
            width="full-below-sm"
          >
            {saving ? "Saving…" : "Save group"}
          </Button>
          <Button
            disabled={saving}
            onClick={onCancel}
            size="md"
            variant="outline"
            width="full-below-sm"
          >
            Cancel
          </Button>
        </SheetDialogActions>
      </SheetDialogFooter>
    </form>
  );
}
