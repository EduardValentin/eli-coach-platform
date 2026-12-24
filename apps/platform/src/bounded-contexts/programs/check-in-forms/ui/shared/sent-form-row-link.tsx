import { CAPTION_CLASS, cn, VALUE_CLASS } from "~/shared/design-system/lib";
import { formatDayFirstDate } from "~/shared/time-format/call-moment";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

type SentFormRowLinkProps = {
  href: string;
  sentAt: Date;
  timeZone: string;
  detail?: ReactNode;
  className?: string;
};

export function SentFormRowLink({
  href,
  sentAt,
  timeZone,
  detail,
  className,
}: SentFormRowLinkProps) {
  return (
    <Link
      className={cn(
        "flex min-h-12 items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-subtle",
        className,
      )}
      data-focus-inset
      to={href}
    >
      <span>
        <span className={cn("block", VALUE_CLASS)}>
          {formatDayFirstDate(sentAt, timeZone)}
        </span>
        {detail && (
          <>
            {" "}
            <span className={cn("block", CAPTION_CLASS)}>{detail}</span>
          </>
        )}
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-text-secondary"
      />
    </Link>
  );
}
