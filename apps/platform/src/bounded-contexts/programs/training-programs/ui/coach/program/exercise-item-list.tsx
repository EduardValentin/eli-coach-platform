import type { ReactNode, RefObject } from "react";

import { cn } from "~/shared/design-system/lib";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ExerciseDetailContent } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/exercise-detail-content";
import { ExerciseNameButton } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/exercise-name-button";
import { exerciseNameOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";

import {
  useItemEditing,
  type ItemListActions,
  type ListedExercise,
} from "./item-editing";

/** `bracket` frames the list as exercises done together, as an interval's are. */
type ItemListFrame = "plain" | "bracket";

const LIST_CLASS: Record<ItemListFrame, string> = {
  plain: "",
  bracket: "grid border-l-2 border-text-primary bg-surface-base",
};

const ROW_CLASS: Record<ItemListFrame, string> = {
  plain: "py-1",
  bracket: "px-3 py-2",
};

type ExerciseItemListProps<Item extends ListedExercise> = {
  label?: string;
  frame?: ItemListFrame;
  items: readonly Item[];
  libraryExercises: readonly LibraryExercise[];
  detailFor: (
    item: Item,
    exercise: LibraryExercise | undefined,
  ) => ExerciseDetailContent | null;
  place?: string;
  emptyText?: string;
  actions: ItemListActions;
  emptyFocus: RefObject<HTMLElement | null>;
  after?: (item: Item) => ReactNode;
  children: (
    item: Item,
    name: string,
    exercise: LibraryExercise | undefined,
  ) => ReactNode;
};

export function ExerciseItemList<Item extends ListedExercise>({
  label,
  frame = "plain",
  items,
  libraryExercises,
  detailFor,
  place,
  emptyText,
  actions,
  emptyFocus,
  after,
  children,
}: ExerciseItemListProps<Item>) {
  const exerciseOf = (item: Item) =>
    libraryExercises.find((other) => other.id === item.exerciseId);
  const nameOf = (item: Item) => exerciseNameOf(exerciseOf(item));
  const menuFor = useItemEditing({ items, actions, emptyFocus, nameOf });

  if (items.length === 0) {
    if (!emptyText) return null;

    return (
      <p
        className={cn(
          LIST_CLASS[frame],
          ROW_CLASS[frame],
          "min-h-10 content-center text-sm font-medium text-text-primary",
        )}
      >
        {emptyText}
      </p>
    );
  }

  return (
    <ol
      aria-label={label}
      className={cn(
        "@container divide-y divide-border-subtle",
        LIST_CLASS[frame],
      )}
    >
      {items.map((item, index) => {
        const exercise = exerciseOf(item);
        const following = after?.(item);

        return (
          <li
            className={cn(
              "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 @lg:grid-cols-[minmax(0,1fr)_auto_auto]",
              ROW_CLASS[frame],
            )}
            data-item-id={item.id}
            data-parity="exercise-item"
            key={item.id}
          >
            <ExerciseNameButton
              detail={detailFor(item, exercise)}
              exercise={exercise}
              place={place}
              size="compact"
              weight="medium"
            />
            <div className="col-span-full row-start-2 flex flex-wrap items-start gap-2 @lg:col-span-1 @lg:col-start-2 @lg:row-start-1">
              {children(item, nameOf(item), exercise)}
            </div>
            <div className="col-start-2 row-start-1 flex @lg:col-start-3">
              {menuFor(index)}
            </div>
            {following && (
              <div className="col-span-full border-t border-border-subtle pt-2">
                {following}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
