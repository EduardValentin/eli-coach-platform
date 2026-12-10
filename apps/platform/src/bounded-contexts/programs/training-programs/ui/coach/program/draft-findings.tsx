import {
  PublishWarnings,
  weekdayAbbreviation,
  type Block,
  type PublishWarning,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { FindingRow, FindingSection } from "./finding-list";
import {
  PublishRefusalList,
  type ClientGender,
  type ListedRefusal,
} from "./publish-refusal-list";

export type FindingTarget = { blockId: string; sessionId?: string };

export type ListedFindings = {
  refusals: readonly ListedRefusal[];
  warnings: readonly PublishWarning[];
};

type DraftFindingsProps = ListedFindings & {
  refusalsHeading?: string;
  blocks: readonly Block[];
  gender: ClientGender;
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

function findingTargetOf(warning: PublishWarning): FindingTarget | null {
  if (!("blockId" in warning)) return null;

  return {
    blockId: warning.blockId,
    sessionId: "sessionId" in warning ? warning.sessionId : undefined,
  };
}

type WarningTextProps = { message: string; hook: string };

function OpeningWarningText({ message, hook }: WarningTextProps) {
  return (
    <span
      className="min-w-0 flex-1 text-sm leading-snug font-medium text-text-primary underline-offset-4 group-hover/finding:underline"
      data-parity={`${hook}-message`}
    >
      {message}
    </span>
  );
}

function WarningText({ message, hook }: WarningTextProps) {
  return (
    <span
      className="min-w-0 flex-1 text-sm leading-snug text-text-secondary"
      data-parity={`${hook}-message`}
    >
      {message}
    </span>
  );
}

function WorthALook({
  warnings,
  onOpen,
}: Pick<DraftFindingsProps, "warnings" | "onOpen">) {
  return (
    <FindingSection heading="Worth a look">
      {warnings.map((warning, index) => {
        const hook = `warning-${index + 1}`;
        const target = findingTargetOf(warning);
        const message = publishWarningText(warning);

        return (
          <li data-parity={hook} key={PublishWarnings.identityOf(warning)}>
            <FindingRow
              arrowHook={`${hook}-arrow`}
              onOpen={target ? () => onOpen(target) : undefined}
            >
              {target ? (
                <OpeningWarningText hook={hook} message={message} />
              ) : (
                <WarningText hook={hook} message={message} />
              )}
            </FindingRow>
          </li>
        );
      })}
    </FindingSection>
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
