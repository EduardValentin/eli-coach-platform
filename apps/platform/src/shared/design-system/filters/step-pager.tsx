import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";

import { FIRST_PAGE, type ListPage } from "../lib/list-paging";
import { Button } from "../primitives/button";

type StepPagerProps = {
  page: ListPage<unknown>;
  onPage: (page: number) => void;
};

/** Pages a list in place, where `ListPager` would change the page address. */
export function StepPager({ page, onPage }: StepPagerProps) {
  if (page.pageCount === FIRST_PAGE) {
    return null;
  }

  return (
    <nav
      aria-label="pagination"
      className="mt-4 flex items-center justify-between gap-3"
    >
      <p className="text-xs text-text-muted" role="status">
        Showing {page.firstShown}–{page.lastShown} of {page.total}
      </p>

      <div className="flex gap-4">
        <StepButton
          icon={ChevronLeft}
          label="Go to previous page"
          onPage={onPage}
          to={page.page > FIRST_PAGE ? page.page - 1 : null}
        />
        <StepButton
          icon={ChevronRight}
          label="Go to next page"
          onPage={onPage}
          to={page.page < page.pageCount ? page.page + 1 : null}
        />
      </div>
    </nav>
  );
}

function StepButton(props: {
  icon: LucideIcon;
  label: string;
  onPage: (page: number) => void;
  to: number | null;
}) {
  const { icon: Icon, label, onPage, to } = props;

  return (
    <Button
      aria-disabled={to === null || undefined}
      aria-label={label}
      onClick={() => {
        if (to !== null) {
          onPage(to);
        }
      }}
      size="icon-xs"
      variant="ghost"
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}
