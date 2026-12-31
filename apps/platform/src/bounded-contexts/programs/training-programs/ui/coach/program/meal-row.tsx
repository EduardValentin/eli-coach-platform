import { Minus } from "lucide-react";
import { useId, type FocusEvent, type ReactNode } from "react";

import {
  IconActionButton,
  InlineProblem,
} from "~/shared/design-system/primitives";

import {
  LONGEST_MEAL_NAME,
  MEAL_TIMES,
  type Meal,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { OptionSelect } from "./option-select";
import { useRowTextField } from "./row-text-field";

export const MEAL_COLUMNS_CLASS =
  "grid grid-cols-[minmax(0,1fr)_6.5rem_2rem] gap-x-2";

const TIME_OPTIONS = MEAL_TIMES.map((time) => ({ value: time, label: time }));

type MealRowProps = {
  meal: Meal;
  /** The meal that has the time she last chose for this one. */
  takenBy: Meal | undefined;
  onRename: (name: string) => void;
  onRetime: (time: string) => void;
  onOpenTimes: () => void;
  /** Absent for the only meal of the day, which stays. */
  onRemove?: () => void;
  onRemoveFocus: (event: FocusEvent<HTMLButtonElement>) => void;
  /** Asked under the row before the meal is removed. */
  removalQuestion?: ReactNode;
};

function parseMealName(text: string): string | null {
  const name = text.trim();

  return name !== "" && name.length <= LONGEST_MEAL_NAME ? name : null;
}

function nameProblem(refusedText: string): string {
  return refusedText.trim() === ""
    ? "Give this meal a name."
    : `Use ${LONGEST_MEAL_NAME} characters at most.`;
}

export function MealRow({
  meal,
  takenBy,
  onRename,
  onRetime,
  onOpenTimes,
  onRemove,
  onRemoveFocus,
  removalQuestion,
}: MealRowProps) {
  const timeProblemId = useId();
  const name = useRowTextField({
    label: `Name of ${meal.name}`,
    value: meal.name,
    format: (value) => value,
    parse: parseMealName,
    problem: nameProblem,
    problemRole: "alert",
    commitOn: "blur",
    onCommit: onRename,
    className: "text-ellipsis",
  });

  return (
    <li className={MEAL_COLUMNS_CLASS} data-meal-id={meal.id}>
      {name.field}
      <OptionSelect
        describedBy={takenBy && timeProblemId}
        emphasis="strong"
        invalid={takenBy && true}
        label={`Time of ${meal.name}`}
        listHeight="short"
        onChange={onRetime}
        onOpen={onOpenTimes}
        options={TIME_OPTIONS}
        value={meal.time}
      />
      {onRemove && (
        <span className="flex items-center justify-center">
          <IconActionButton
            hint="Remove"
            icon={Minus}
            label={`Remove ${meal.name}`}
            onClick={onRemove}
            onFocus={onRemoveFocus}
          />
        </span>
      )}
      {(name.problem || takenBy) && (
        <div className="col-span-3 mt-1.5 grid gap-1.5">
          {name.problem}
          {takenBy && (
            <InlineProblem
              className="wrap-anywhere"
              id={timeProblemId}
              role="alert"
            >
              {`${takenBy.time} is taken by ${takenBy.name}. Choose another time.`}
            </InlineProblem>
          )}
        </div>
      )}
      {removalQuestion && (
        <div className="col-span-3 mt-3">{removalQuestion}</div>
      )}
    </li>
  );
}
