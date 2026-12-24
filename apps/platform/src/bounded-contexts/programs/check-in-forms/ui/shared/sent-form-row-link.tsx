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
  marks?: ReactNode;
  className?: string;
};

export function SentFormRowLink({
  href,
  sentAt,
  timeZone,
  detail,
  marks,
  className,
}: SentFormRowLinkProps) {
  const moment = (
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
  );

  return (
    <Link
      className={cn(
        "flex min-h-12 items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-subtle",
        { "gap-1 sm:gap-4": marks },
        className,
      )}
      data-focus-inset
      to={href}
    >
      {marks ? (
        <span className="flex min-w-0 flex-1 flex-col items-start gap-x-2 gap-y-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {moment} {marks}
        </span>
      ) : (
        moment
      )}
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 text-text-secondary"
      />
    </Link>
  );
}
