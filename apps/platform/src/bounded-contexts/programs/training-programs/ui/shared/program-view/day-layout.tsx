import { cn, LABEL_CLASS } from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";
import type { ReactNode } from "react";

export const DAY_GUTTER_CLASS = "px-4 @md:px-6";

export const DAY_CARD_CLASS = cn(
  cardVariants({ variant: "panel" }),
  DAY_GUTTER_CLASS,
  "py-4 @md:py-5",
);

export const DAY_TITLE_CLASS =
  "font-heading text-[1.375rem]/7 tracking-tight text-text-primary";

export const QUIET_INK_CLASS = "text-sm text-text-secondary";

/** The name column beside a 27rem table column from the `@3xl` container up. */
export const TABLE_BESIDE_CLASS = "@3xl:grid-cols-[minmax(0,1fr)_27rem]";

export const TABLE_HEAD_CLASS = cn(LABEL_CLASS, "py-1.5");

export const TABLE_CELL_CLASS = "h-11 p-0 align-middle @3xl:h-12";

/** A printed table row: the viewer's row on screen, a handwriting line on paper. */
export const DOCUMENT_CELL_CLASS = "h-document-row align-middle";

type UnitListSize = "viewer" | "document";

const UNIT_LIST_CLASSES: Record<
  UnitListSize,
  { list: string | undefined; item: string }
> = {
  viewer: {
    list: "border-t border-border-subtle first:border-t-0",
    item: cn("py-4 @3xl:py-5", DAY_GUTTER_CLASS),
  },
  document: {
    list: undefined,
    item: "not-first:pt-document-paragraph not-last:pb-document-paragraph",
  },
};

export function UnitList<Item>({
  items,
  keyOf,
  size = "viewer",
  children,
}: {
  items: readonly Item[];
  keyOf: (item: Item) => string;
  size?: UnitListSize;
  children: (item: Item, index: number) => ReactNode;
}) {
  const classes = UNIT_LIST_CLASSES[size];

  return (
    <ol className={classes.list}>
      {items.map((item, index) => (
        <li
          className={cn(
            "border-t border-border-subtle first:border-t-0",
            classes.item,
          )}
          key={keyOf(item)}
        >
          {children(item, index)}
        </li>
      ))}
    </ol>
  );
}
