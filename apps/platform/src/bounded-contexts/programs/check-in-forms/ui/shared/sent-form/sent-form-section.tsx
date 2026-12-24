import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";
import { useId, type ReactNode } from "react";

export type SentFormLayout = {
  density?: "default" | "compact";
  headingLevel?: "h2" | "h3";
};

type SentFormSectionProps = SentFormLayout & {
  title: string;
  icon?: ReactNode;
  children: (headingId: string) => ReactNode;
};

export function SentFormSection({
  title,
  icon,
  density = "default",
  headingLevel: Heading = "h2",
  children,
}: SentFormSectionProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={cn(cardVariants({ variant: "panel" }), {
        "p-5 sm:p-6": density === "default",
        "p-4": density === "compact",
      })}
    >
      <Heading
        className={cn(WIDGET_TITLE_CLASS, "mb-4", {
          "flex items-center gap-2": icon,
        })}
        id={headingId}
      >
        {icon}
        {title}
      </Heading>
      {children(headingId)}
    </section>
  );
}
