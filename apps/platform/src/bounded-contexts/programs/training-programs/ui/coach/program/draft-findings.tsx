import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import { Button } from "~/shared/design-system/primitives";

import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import type {
  Block,
  PublishWarning,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { PublishRefusalList, type ListedRefusal } from "./publish-refusal-list";

export type FindingTarget = { blockId: string; sessionId?: string };

type DraftFindingsProps = {
  refusals: readonly ListedRefusal[];
  warnings: readonly PublishWarning[];
  refusalsHeading?: string;
  blocks: readonly Block[];
  gender: ProgramDraftView["client"]["gender"];
  onOpen: (target: FindingTarget) => void;
};

function WarningEntry({
  warning,
  onOpen,
}: {
  warning: PublishWarning;
  onOpen: (target: FindingTarget) => void;
}) {
  const { blockId, sessionId, message } = warning;
  if (blockId === undefined) return message;

  return (
    <Button
      onClick={() => onOpen({ blockId, sessionId })}
      size="inline"
      variant="link"
    >
      {message}
    </Button>
  );
}

function WorthALook({
  warnings,
  onOpen,
}: Pick<DraftFindingsProps, "warnings" | "onOpen">) {
  return (
    <section aria-label="Worth a look">
      <h3 className={cn(EYEBROW_CLASS, "mb-2")}>Worth a look</h3>
      <ul className="grid list-disc gap-2 pl-5 text-sm text-text-secondary">
        {warnings.map((warning, index) => (
          <li data-parity={`warning-${index + 1}`} key={warning.message}>
            <WarningEntry onOpen={onOpen} warning={warning} />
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
