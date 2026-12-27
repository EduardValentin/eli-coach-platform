import { ChevronDown } from "lucide-react";

import { Button } from "~/shared/design-system/primitives";

import type { TextPart } from "./program-text";
import {
  DisclosureContent,
  DisclosureTrigger,
  TextDisclosureGroup,
} from "./text-disclosure";
import { TextParts } from "./text-parts";

const LIFESTYLE = "lifestyle";

/** The program's lifestyle texts, closed under their own name until the reader asks for them. */
export function LifestyleTexts({ parts }: { parts: readonly TextPart[] }) {
  if (parts.length === 0) return null;

  return (
    <TextDisclosureGroup>
      <div className="mt-3 grid grid-cols-1 justify-items-start gap-3 px-3">
        <DisclosureTrigger value={LIFESTYLE}>
          <Button
            className="text-sm"
            size="inline"
            variant="disclosure"
            weight="semibold"
          >
            Lifestyle
            <ChevronDown aria-hidden="true" />
          </Button>
        </DisclosureTrigger>
        <DisclosureContent value={LIFESTYLE}>
          <div className="min-w-0">
            <TextParts headingLevel="h3" parts={parts} />
          </div>
        </DisclosureContent>
      </div>
    </TextDisclosureGroup>
  );
}
