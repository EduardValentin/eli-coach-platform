import {
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
} from "~/shared/design-system/layout";
import { CAPTION_CLASS, cn, VALUE_CLASS } from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import {
  Button,
  RowActionsMenu,
  type RowMenuAction,
} from "~/shared/design-system/primitives";
import { ArrowLeftRight, Plus } from "lucide-react";
import type { ReactNode, Ref } from "react";

import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

type SwapGroupListProps = {
  swapGroups: readonly SwapGroupView[];
  rowActionsOf: (swapGroup: SwapGroupView) => readonly RowMenuAction[];
  rowMenuRefOf: (swapGroup: SwapGroupView) => Ref<HTMLButtonElement>;
  newSwapGroupRef: Ref<HTMLButtonElement>;
  onNewSwapGroup: () => void;
  confirmation?: ReactNode;
};

function foodCountOf({ foodIds }: SwapGroupView): string {
  if (foodIds.length === 0) return "No foods";

  return foodIds.length === 1 ? "1 food" : `${foodIds.length} foods`;
}

export function SwapGroupList({
  swapGroups,
  rowActionsOf,
  rowMenuRefOf,
  newSwapGroupRef,
  onNewSwapGroup,
  confirmation,
}: SwapGroupListProps) {
  return (
    <>
      <SheetDialogBody>
        {swapGroups.length === 0 ? (
          <EmptyState
            description="Foods in a swap group can replace each other."
            icon={ArrowLeftRight}
            title="No swap groups yet"
          />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {swapGroups.map((swapGroup) => (
              <li
                className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                key={swapGroup.id}
              >
                <div className="min-w-0 flex-1">
                  <p className={cn(VALUE_CLASS, "wrap-anywhere")}>
                    {swapGroup.name}
                  </p>
                  <p className={CAPTION_CLASS}>{foodCountOf(swapGroup)}</p>
                </div>
                <RowActionsMenu
                  actions={rowActionsOf(swapGroup)}
                  label={`Actions for ${swapGroup.name}`}
                  triggerRef={rowMenuRefOf(swapGroup)}
                />
              </li>
            ))}
          </ul>
        )}
      </SheetDialogBody>
      <SheetDialogFooter>
        {confirmation ?? (
          <SheetDialogActions>
            <Button
              onClick={onNewSwapGroup}
              ref={newSwapGroupRef}
              size="md"
              variant="primary"
              width="full-below-sm"
            >
              <Plus aria-hidden="true" size={16} />
              New swap group
            </Button>
          </SheetDialogActions>
        )}
      </SheetDialogFooter>
    </>
  );
}
