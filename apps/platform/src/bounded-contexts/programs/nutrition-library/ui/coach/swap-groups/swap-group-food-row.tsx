import { describedByOf } from "~/shared/design-system/lib";
import { Checkbox } from "~/shared/design-system/primitives";
import { TriangleAlert } from "lucide-react";
import { useId } from "react";

import type { FoodView } from "~/bounded-contexts/programs/nutrition-library/public/foods";

type SwapGroupFoodRowProps = {
  food: FoodView;
  checked: boolean;
  otherSwapGroupName: string | undefined;
  disabled: boolean;
  onToggle: () => void;
};

export function SwapGroupFoodRow({
  food,
  checked,
  otherSwapGroupName,
  disabled,
  onToggle,
}: SwapGroupFoodRowProps) {
  const nameId = useId();
  const caloriesId = useId();
  const groupLineId = useId();

  return (
    <li>
      {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- the Checkbox inside is the control and the food's name its text; the rule does not look deep enough to find it */}
      <label className="flex min-h-12 items-start gap-3 py-3">
        <Checkbox
          aria-describedby={describedByOf(
            caloriesId,
            otherSwapGroupName === undefined ? undefined : groupLineId,
          )}
          aria-labelledby={nameId}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onToggle}
        />
        <span className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-1">
          <span className="grid min-w-0 flex-1 basis-28 gap-1">
            <span
              className="text-sm wrap-anywhere text-text-primary"
              id={nameId}
            >
              {food.name}
            </span>
            {otherSwapGroupName !== undefined &&
              (checked ? (
                <span
                  className="flex items-start gap-2 text-sm wrap-anywhere text-feedback-warning"
                  id={groupLineId}
                >
                  <TriangleAlert
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                    size={16}
                  />
                  {`Moves here from “${otherSwapGroupName}” when you save`}
                </span>
              ) : (
                <span
                  className="text-sm wrap-anywhere text-text-secondary"
                  id={groupLineId}
                >
                  {`In “${otherSwapGroupName}”`}
                </span>
              ))}
          </span>
          <span
            className="shrink-0 text-sm whitespace-nowrap text-text-primary tabular-nums"
            id={caloriesId}
          >
            {`${food.kcal} kcal / 100 g`}
          </span>
        </span>
      </label>
    </li>
  );
}
