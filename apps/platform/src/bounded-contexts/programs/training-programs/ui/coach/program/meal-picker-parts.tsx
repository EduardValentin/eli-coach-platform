import { useRef, type ReactNode } from "react";

import { StepPager } from "~/shared/design-system/filters";
import { pageOf } from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import { Button } from "~/shared/design-system/primitives";

export const ITEMS_PER_PAGE = 10;

type PickerRowProps = {
  visual: ReactNode;
  title: string;
  facts: ReactNode;
  action: ReactNode;
};

export function PickerRow({ visual, title, facts, action }: PickerRowProps) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(2rem,auto)] items-center gap-3">
      <div aria-hidden="true">{visual}</div>
      <div>
        <h3 className="text-sm font-semibold wrap-anywhere text-text-primary">
          {title}
        </h3>
        <p className="text-sm text-text-secondary tabular-nums">{facts}</p>
      </div>
      {action}
    </div>
  );
}

type PagedListProps<Item> = {
  label: string;
  className: string;
  listClassName?: string;
  items: readonly Item[];
  page: number;
  onPage: (page: number) => void;
  rowOf: (item: Item) => ReactNode;
};

export function PagedList<Item>({
  label,
  className,
  listClassName,
  items,
  page,
  onPage,
  rowOf,
}: PagedListProps<Item>) {
  const list = useRef<HTMLUListElement>(null);
  const shown = pageOf(items, { page, perPage: ITEMS_PER_PAGE });

  function turnTo(next: number) {
    list.current?.firstElementChild?.scrollIntoView({ block: "nearest" });
    onPage(next);
  }

  return (
    <div className={className}>
      <ul aria-label={label} className={listClassName} ref={list}>
        {shown.items.map(rowOf)}
      </ul>
      <StepPager onPage={turnTo} page={shown} />
    </div>
  );
}

type EmptyListProps = {
  title: string;
  description: string;
  action: string;
  onAction: () => void;
};

export function EmptyList({
  title,
  description,
  action,
  onAction,
}: EmptyListProps) {
  return (
    <div className="mt-4">
      <EmptyState
        action={
          <Button onClick={onAction} size="xs" variant="outline">
            {action}
          </Button>
        }
        density="compact"
        description={description}
        title={title}
      />
    </div>
  );
}
