import { ChevronDown, ChevronsUpDown, ChevronUp } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/cn";

export type TableSort = "ascending" | "descending" | "none";

type TableLayout = "default" | "stack-below-md";

export type TableStackArea = "primary" | "aside" | "meta" | "full";

const TableLayoutContext = React.createContext<TableLayout>("default");

function useStacked(): boolean {
  return React.useContext(TableLayoutContext) === "stack-below-md";
}

const STACK_AREA_CLASSES: Record<TableStackArea, string> = {
  primary: "max-md:order-1 max-md:min-w-0 max-md:flex-1 max-md:break-all",
  aside: "max-md:order-1 max-md:ml-3 max-md:flex-none max-md:whitespace-nowrap",
  meta: "max-md:order-3 max-md:mt-0.5 max-md:text-sm max-md:text-text-secondary",
  full: "max-md:order-4 max-md:basis-full",
};

type TableColumnSpacing = "default" | "compact";

const COLUMN_SPACING_CLASSES: Record<TableColumnSpacing, string> = {
  default: "px-6",
  compact: "px-3",
};

type SortableHeadProps = {
  onSort: () => void;
  sort: TableSort;
};

type PlainHeadProps = {
  onSort?: never;
  sort?: never;
};

type TableHeadProps = React.ComponentPropsWithoutRef<"th"> &
  (SortableHeadProps | PlainHeadProps) & { spacing?: TableColumnSpacing };

const SORT_ICONS = {
  ascending: ChevronUp,
  descending: ChevronDown,
  none: ChevronsUpDown,
} satisfies Record<TableSort, React.ElementType>;

export function Table({
  className,
  layout = "default",
  ...props
}: React.ComponentPropsWithoutRef<"table"> & { layout?: TableLayout }) {
  const stacked = layout === "stack-below-md";

  return (
    <TableLayoutContext.Provider value={layout}>
      <div
        className="relative w-full overflow-x-auto has-[[data-slot=table-message]]:@container"
        data-slot="table-container"
      >
        <table
          className={cn(
            "w-full caption-bottom text-sm",
            { "max-md:block": stacked },
            className,
          )}
          data-layout={stacked ? layout : undefined}
          data-slot="table"
          role={stacked ? "table" : undefined}
          {...props}
        />
      </div>
    </TableLayoutContext.Provider>
  );
}

export function TableHeader({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"thead">) {
  const stacked = useStacked();

  return (
    <thead
      className={cn(
        "[&_tr]:bg-surface-quiet/50",
        { "max-md:sr-only": stacked },
        className,
      )}
      data-slot="table-header"
      role={stacked ? "rowgroup" : undefined}
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"tbody">) {
  const stacked = useStacked();

  return (
    <tbody
      className={cn(
        "[&_tr:last-child]:border-0",
        {
          "max-md:block max-md:[&>tr]:flex max-md:[&>tr]:flex-wrap max-md:[&>tr]:items-start max-md:[&>tr]:px-4 max-md:[&>tr]:py-3 max-md:[&>tr]:after:order-2 max-md:[&>tr]:after:basis-full max-md:[&>tr]:after:content-['']":
            stacked,
        },
        className,
      )}
      data-slot="table-body"
      role={stacked ? "rowgroup" : undefined}
      {...props}
    />
  );
}

export function TableRow({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"tr">) {
  const stacked = useStacked();

  return (
    <tr
      className={cn(
        "border-b border-border-default/50 transition-colors hover:bg-surface-quiet/50",
        className,
      )}
      data-slot="table-row"
      role={stacked ? "row" : undefined}
      {...props}
    />
  );
}

export function TableHead({
  children,
  className,
  onSort,
  sort,
  spacing = "default",
  ...props
}: TableHeadProps) {
  const stacked = useStacked();

  return (
    <th
      aria-sort={sort}
      className={cn(
        "py-4 text-left align-middle text-label whitespace-nowrap text-text-secondary uppercase",
        COLUMN_SPACING_CLASSES[spacing],
        className,
      )}
      data-slot="table-head"
      role={stacked ? "columnheader" : undefined}
      {...props}
    >
      {sort ? (
        <SortButton onSort={onSort} sort={sort}>
          {children}
        </SortButton>
      ) : (
        children
      )}
    </th>
  );
}

function SortButton({
  children,
  onSort,
  sort,
}: SortableHeadProps & { children: React.ReactNode }) {
  const SortIcon = SORT_ICONS[sort];
  const sorted = sort !== "none";

  return (
    <button
      className="inline-flex items-center gap-1 rounded-field text-[length:inherit] font-semibold tracking-[inherit] text-inherit uppercase outline-none transition-colors hover:text-primary focus-visible:ring-[3px] focus-visible:ring-focus-ring/50"
      onClick={onSort}
      type="button"
    >
      <span className={cn({ "text-primary": sorted })}>{children}</span>
      <SortIcon
        aria-hidden="true"
        className={cn("size-3", {
          "text-primary": sorted,
          "text-text-muted": !sorted,
        })}
      />
    </button>
  );
}

export function TableCell({
  children,
  className,
  spacing = "default",
  stackArea = "full",
  ...props
}: React.ComponentPropsWithoutRef<"td"> & {
  spacing?: TableColumnSpacing;
  stackArea?: TableStackArea;
}) {
  const stacked = useStacked();

  return (
    <td
      className={cn(
        "py-4 align-middle",
        COLUMN_SPACING_CLASSES[spacing],
        {
          "max-md:block max-md:p-0": stacked,
          [STACK_AREA_CLASSES[stackArea]]: stacked,
        },
        className,
      )}
      data-slot="table-cell"
      data-stack-area={stacked ? stackArea : undefined}
      role={stacked ? "cell" : undefined}
      {...props}
    >
      {stacked && stackArea === "meta" && (
        <span
          aria-hidden="true"
          className="hidden whitespace-pre max-md:[[data-stack-area=meta]~[data-stack-area=meta]>&]:inline"
          data-slot="table-stack-separator"
        >
          {" · "}
        </span>
      )}
      {children}
    </td>
  );
}

export function TableMessage({
  children,
  colSpan,
}: {
  children: React.ReactNode;
  colSpan: number;
}) {
  const stacked = useStacked();

  return (
    <TableRow>
      <TableCell className="p-0" colSpan={colSpan}>
        <div
          className={cn("sticky left-0 w-[100cqw]", {
            "max-md:w-full": stacked,
          })}
          data-slot="table-message"
        >
          {children}
        </div>
      </TableCell>
    </TableRow>
  );
}
