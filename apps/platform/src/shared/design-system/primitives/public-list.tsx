import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../lib/cn";

interface PublicListItem {
  leadIn?: string;
  text: string;
}

interface PublicListProps {
  items: readonly PublicListItem[];
  marker: "tick" | "number";
  columns?: "one" | "two";
  tone?: "primary" | "secondary";
}

export function PublicList({
  items,
  marker,
  columns = "one",
  tone = "primary",
}: PublicListProps) {
  if (items.length === 0) {
    return null;
  }

  const List = marker === "number" ? "ol" : "ul";

  return (
    <List
      className={cn("grid grid-cols-1 gap-x-10", {
        "md:grid-cols-2": columns === "two",
      })}
      data-parity="public-list"
      role="list"
    >
      {items.map(({ leadIn, text }, index) => (
        <li
          className="flex items-start gap-4 border-t border-border-subtle py-5"
          key={`${leadIn ?? ""}${text}`}
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full text-base font-bold tabular-nums",
              {
                "-mt-px": !leadIn,
                "bg-brand-primary-surface text-brand-primary":
                  tone === "primary",
                "bg-brand-secondary-surface text-brand-secondary":
                  tone === "secondary",
              },
            )}
            data-parity={`list-marker-${index + 1}`}
          >
            {marker === "number" ? (
              index + 1
            ) : (
              <Check size={16} strokeWidth={2.5} />
            )}
          </span>
          {leadIn ? (
            <span className="min-w-0">
              <strong className="block text-lg/7 font-semibold text-text-primary">
                {leadIn}
              </strong>
              <span className="mt-1 block text-base leading-relaxed text-copy-muted">
                {text}
              </span>
            </span>
          ) : (
            <span className="min-w-0 text-base/[26px] text-text-primary">
              {text}
            </span>
          )}
        </li>
      ))}
    </List>
  );
}

interface PublicListHeadingProps {
  level: "h2" | "h3" | "h4";
  children: ReactNode;
}

export function PublicListHeading({ level, children }: PublicListHeadingProps) {
  const Heading = level;

  return (
    <Heading className="mb-4 font-heading text-xl font-medium text-text-primary md:text-2xl">
      {children}
    </Heading>
  );
}
