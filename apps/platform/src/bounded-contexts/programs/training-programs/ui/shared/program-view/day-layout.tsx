import { cn, LABEL_CLASS } from "~/shared/design-system/lib";
import type { ReactNode } from "react";

export const DAY_GUTTER_CLASS = "px-4 @3xl:px-6";

export const QUIET_INK_CLASS = "text-sm text-text-secondary";

/** The name column beside a 27rem table column from the `@3xl` container up. */
export const TABLE_BESIDE_CLASS = "@3xl:grid-cols-[minmax(0,1fr)_27rem]";

export const TABLE_HEAD_CLASS = cn(LABEL_CLASS, "py-1.5");

export const TABLE_CELL_CLASS = "h-11 p-0 align-middle @3xl:h-12";

/** A printed table row: the viewer's row on screen, a handwriting line on paper. */
export const DOCUMENT_CELL_CLASS = "h-document-row align-middle";

export function UnitList<Item>({
  items,
  keyOf,
  children,
}: {
  items: readonly Item[];
  keyOf: (item: Item) => string;
  children: (item: Item, index: number) => ReactNode;
}) {
  return (
    <ol className="border-t border-border-subtle first:border-t-0">
      {items.map((item, index) => (
        <li
          className={cn(
            "border-t border-border-subtle py-4 first:border-t-0 @3xl:py-5",
            DAY_GUTTER_CLASS,
          )}
          key={keyOf(item)}
        >
          {children(item, index)}
        </li>
      ))}
    </ol>
  );
}
