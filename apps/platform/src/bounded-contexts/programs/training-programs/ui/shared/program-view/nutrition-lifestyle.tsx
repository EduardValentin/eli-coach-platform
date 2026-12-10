import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { SettingsBody, SettingsSection } from "~/shared/design-system/portal";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/shared/design-system/primitives";
import { Leaf } from "lucide-react";

import type { PlacedTexts } from "./program-text-placement";
import type { TextPart } from "./program-text";
import { TextParts } from "./text-parts";

const HEADING_ID = "program-nutrition-lifestyle";

type Topic = { id: string; title: string; parts: TextPart[] };

type NutritionLifestyleProps = {
  texts: Pick<PlacedTexts, "nutrition" | "lifestyle">;
};

/** One written topic reads under its own name; both share a section, each opening on request. */
export function NutritionLifestyle({ texts }: NutritionLifestyleProps) {
  const topics: Topic[] = [
    { id: "nutrition", title: "Nutrition", parts: texts.nutrition },
    { id: "lifestyle", title: "Lifestyle", parts: texts.lifestyle },
  ].filter((topic) => topic.parts.length > 0);

  if (topics.length === 0) return null;

  if (topics.length === 1) {
    const [topic] = topics;

    return (
      <SettingsSection
        data-parity-root="NutritionLifestyle"
        headingId={HEADING_ID}
        icon={Leaf}
        title={topic.title}
      >
        <SettingsBody>
          <TextParts headingLevel="h3" parts={topic.parts} />
        </SettingsBody>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection
      data-parity-root="NutritionLifestyle"
      headingId={HEADING_ID}
      icon={Leaf}
      title="Nutrition and lifestyle"
    >
      <Accordion collapsible type="single">
        {topics.map((topic) => (
          <AccordionItem
            data-parity="text-topic"
            key={topic.id}
            value={topic.id}
          >
            <AccordionTrigger
              className={cn(
                WIDGET_TITLE_CLASS,
                "min-h-14 px-5 hover:bg-surface-subtle sm:px-6",
              )}
              layout="title"
            >
              {topic.title}
            </AccordionTrigger>
            <AccordionContent className="px-5 pt-1 pb-5 sm:px-6">
              <TextParts headingLevel="h4" parts={topic.parts} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </SettingsSection>
  );
}
