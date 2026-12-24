import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";
import { useId, type ReactNode } from "react";

type SentFormSectionProps = {
  title: string;
  icon?: ReactNode;
  children: (headingId: string) => ReactNode;
};

export function SentFormSection({
  title,
  icon,
  children,
}: SentFormSectionProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={cn(cardVariants({ variant: "panel" }), "p-5 sm:p-6")}
    >
      <h2
        className={cn(WIDGET_TITLE_CLASS, "mb-4", {
          "flex items-center gap-2": icon,
        })}
        id={headingId}
      >
        {icon}
        {title}
      </h2>
      {children(headingId)}
    </section>
  );
}
