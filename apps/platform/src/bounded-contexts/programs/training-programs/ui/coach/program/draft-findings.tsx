import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import { ArrowRight } from "lucide-react";

import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  PublishWarnings,
  weekdayAbbreviation,
  type Block,
  type PublishWarning,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import {
  FINDING_ROW_CLASS,
  PublishRefusalList,
  type ListedRefusal,
} from "./publish-refusal-list";

export type FindingTarget = { blockId: string; sessionId?: string };

type DraftFindingsProps = {
  refusals: readonly ListedRefusal[];
  warnings: readonly PublishWarning[];
  refusalsHeading?: string;
  blocks: readonly Block[];
  gender: ProgramDraftView["client"]["gender"];
  onOpen: (target: FindingTarget) => void;
};

function publishWarningText(warning: PublishWarning): string {
  switch (warning.code) {
    case "loading-weeks-without-deload":
      return `More than ${warning.limit} loading weeks without a Deload`;
    case "strength-for-beginner":
      return "Strength for a client whose level is beginner";
    case "large-muscle-on-one-day":
      return `${warning.muscleGroup} is trained on fewer than 2 days`;
    case "hard-days-in-a-row": {
      const [first, second] = warning.days;

      return `Two hard days in a row without rest or easy cardio (${weekdayAbbreviation(first)} and ${weekdayAbbreviation(second)})`;
    }
    case "hard-rounds-before-heavy-legs":
      return `HIIT the day before ${warning.sessionName}`;
    case "too-many-hard-rounds":
      return `More than ${warning.limit} HIIT sessions a week`;
    case "superset-same-muscle":
      return `${warning.sessionName} supersets two exercises on the same muscle`;
    case "session-over-target":
      return `${warning.sessionName}, ${warning.minutes} min runs over the target`;
  }
}

function WarningRow({
  warning,
  hook,
  onOpen,
}: {
  warning: PublishWarning;
  hook: string;
  onOpen: (target: FindingTarget) => void;
}) {
  const message = publishWarningText(warning);
  if (!("blockId" in warning)) {
    return (
      <div className={FINDING_ROW_CLASS}>
        <span
          className="min-w-0 flex-1 text-sm leading-snug text-text-secondary"
          data-parity={`${hook}-message`}
        >
          {message}
        </span>
      </div>
    );
  }

  return (
    <button
      className={cn("group/warning rounded-field", FINDING_ROW_CLASS)}
      onClick={() =>
        onOpen({
          blockId: warning.blockId,
          sessionId: "sessionId" in warning ? warning.sessionId : undefined,
        })
      }
      type="button"
    >
      <span
        className="min-w-0 flex-1 text-sm leading-snug font-medium text-text-primary underline-offset-4 group-hover/warning:underline"
        data-parity={`${hook}-message`}
      >
        {message}
      </span>
      <ArrowRight
        aria-hidden="true"
        className="shrink-0 text-text-secondary group-hover/warning:text-text-primary"
        data-parity={`${hook}-arrow`}
        size={16}
      />
    </button>
  );
}

function WorthALook({
  warnings,
  onOpen,
}: Pick<DraftFindingsProps, "warnings" | "onOpen">) {
  return (
    <section aria-label="Worth a look">
      <h3 className={cn(EYEBROW_CLASS, "mb-2")}>Worth a look</h3>
      <ul className="divide-y divide-border-subtle">
        {warnings.map((warning, index) => (
          <li
            data-parity={`warning-${index + 1}`}
            key={PublishWarnings.identityOf(warning)}
          >
            <WarningRow
              hook={`warning-${index + 1}`}
              onOpen={onOpen}
              warning={warning}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DraftFindings({
  refusals,
  warnings,
  refusalsHeading,
  blocks,
  gender,
  onOpen,
}: DraftFindingsProps) {
  return (
    <div className="grid gap-6">
      {refusals.length > 0 && (
        <PublishRefusalList
          blocks={blocks}
          gender={gender}
          heading={refusalsHeading}
          onOpenBlock={(blockId) => onOpen({ blockId })}
          refusals={refusals}
        />
      )}
      {warnings.length > 0 && (
        <WorthALook onOpen={onOpen} warnings={warnings} />
      )}
    </div>
  );
}
