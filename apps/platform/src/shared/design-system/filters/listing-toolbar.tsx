import type { ReactNode } from "react";

import { cn } from "../lib/cn";

const PAIRS_FOUR_FILTERS_BELOW_MD =
  "sm:max-md:has-[>*:nth-child(4)]:grid-flow-row sm:max-md:has-[>*:nth-child(4)]:grid-cols-2";

type ListingToolbarProps = {
  filters?: ReactNode;
  search?: ReactNode;
  view?: ReactNode;
};

export function ListingToolbar({ filters, search, view }: ListingToolbarProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-x-6">
      <div className="grid w-full gap-3 sm:w-fit sm:max-w-full">
        {view}
        {filters && (
          <div
            className={cn(
              "grid gap-3 sm:grid-flow-col sm:auto-cols-fr",
              PAIRS_FOUR_FILTERS_BELOW_MD,
            )}
          >
            {filters}
          </div>
        )}
      </div>
      {search && (
        <div className="grid w-full gap-3 sm:w-fit sm:max-w-full">{search}</div>
      )}
    </div>
  );
}
