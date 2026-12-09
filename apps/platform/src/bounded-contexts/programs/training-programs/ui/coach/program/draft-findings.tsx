import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import { ArrowRight } from "lucide-react";

import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import type {
  Block,
  PublishWarning,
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

function WarningRow({
  warning,
  hook,
  onOpen,
}: {
  warning: PublishWarning;
  hook: string;
  onOpen: (target: FindingTarget) => void;
}) {
  const { blockId, sessionId, message } = warning;
  if (blockId === undefined) {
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
      onClick={() => onOpen({ blockId, sessionId })}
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
          <li data-parity={`warning-${index + 1}`} key={warning.message}>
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
