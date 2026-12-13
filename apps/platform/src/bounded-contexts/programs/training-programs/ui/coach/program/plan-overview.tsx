import { Alert, AlertAction, Button } from "~/shared/design-system/primitives";
import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";

import {
  BLOCK_TYPE_LABELS,
  PlanSequence,
  ProgramSuggestions,
  type Block,
  type ClientLevel,
  type LibraryExercise,
  type PlaceRefusal,
  type ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { subjectPronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";
import { weeksText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";
import { PlanBlockList, type BlocksUpdate } from "./plan-block-list";
import { usePlaceHeading } from "./place-heading";
import { PlanTimeline } from "./plan-timeline";
import type { PlanStandings } from "./plan-standings";
import { blockIdOf, placeRefusalMessage } from "./place-refusals";

type PlanOverviewProps = {
  content: ProgramContent;
  level: ClientLevel;
  libraryExercises: readonly LibraryExercise[];
  onChange: (update: BlocksUpdate) => void;
  onOpenBlock: (blockId: string) => void;
  onAddBlock: () => void;
  onUseSuggestion: () => void;
  onRestoreStartedBlocks: () => void;
  settings: ReactNode;
  standings?: PlanStandings;
};

const CLIENT_OF_LEVEL: Record<ClientLevel, string> = {
  beginner: "a beginner client",
  intermediate: "an intermediate client",
  advanced: "an advanced client",
};

function SuggestionBanner({
  level,
  onUse,
}: {
  level: ClientLevel;
  onUse: () => void;
}) {
  const placeHeading = usePlaceHeading();
  const plan = ProgramSuggestions.suggestedBlocks(level)
    .map(
      (block) => `${BLOCK_TYPE_LABELS[block.type]} ${weeksText(block.weeks)}`,
    )
    .join(" → ");

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border-default bg-surface-base p-4"
      data-parity="suggestion-banner"
    >
      <p className="text-sm text-text-primary">{`Suggested for ${CLIENT_OF_LEVEL[level]}: ${plan}`}</p>
      <Button
        onClick={() => {
          onUse();
          placeHeading.current?.focus();
        }}
        size="sm"
      >
        Use suggestion
      </Button>
    </div>
  );
}

function problemsByBlock(
  blocks: readonly Block[],
  placeRefusals: readonly PlaceRefusal[],
): Map<string, string[]> {
  const byBlock = new Map<string, string[]>();
  const add = (blockId: string, message: string | null) => {
    if (message === null) return;
    byBlock.set(blockId, [...(byBlock.get(blockId) ?? []), message]);
  };
  for (const problem of PlanSequence.problemsOf(blocks)) {
    add(problem.blockId, PlanSequence.messageOf(problem));
  }
  for (const refusal of placeRefusals) {
    const blockId = blockIdOf(refusal);
    if (blockId !== null) add(blockId, placeRefusalMessage(refusal, blocks));
  }

  return byBlock;
}

// A missing block has no row to carry its refusal, so the alert names it in
// a line of its own.
function PlaceAlert({
  standings,
  onRestore,
}: {
  standings: PlanStandings;
  onRestore: () => void;
}) {
  const placeHeading = usePlaceHeading();
  const { firstName, gender } = standings.client;
  const pronoun = subjectPronoun(gender);

  function restore() {
    flushSync(onRestore);
    placeHeading.current?.focus();
  }

  return (
    <Alert
      action={
        <AlertAction onClick={restore}>
          <RotateCcw aria-hidden="true" />
          Restore started blocks
        </AlertAction>
      }
      data-parity="place-alert"
    >
      <p>{`This draft would move ${firstName} from where ${pronoun.lower} ${pronoun.isVerb} in the plan.`}</p>
      {standings.placeRefusals.map((refusal) =>
        refusal.code === "started-block-missing" ? (
          <p className="font-normal" key={refusal.originId}>
            {`${BLOCK_TYPE_LABELS[refusal.type]}, block ${refusal.place}, has started and is missing.`}
          </p>
        ) : null,
      )}
    </Alert>
  );
}

export function PlanOverview({
  content,
  level,
  libraryExercises,
  onChange,
  onOpenBlock,
  onAddBlock,
  onUseSuggestion,
  onRestoreStartedBlocks,
  settings,
  standings,
}: PlanOverviewProps) {
  const { blocks } = content.plan;
  const placeRefusals = standings?.placeRefusals ?? [];

  return (
    <section className="grid grid-cols-1 gap-6" data-parity-root="PlanOverview">
      <div
        className="flex flex-wrap items-center gap-x-6 gap-y-3"
        data-parity="plan-overview-settings"
      >
        <h2 className="sr-only">Plan overview</h2>
        {settings}
      </div>
      {blocks.length === 0 ? (
        <SuggestionBanner level={level} onUse={onUseSuggestion} />
      ) : (
        <>
          <PlanTimeline
            blocks={blocks}
            onOpenBlock={(blockIndex) => onOpenBlock(blocks[blockIndex].id)}
            standings={standings}
          />
          {standings && placeRefusals.length > 0 && (
            <PlaceAlert
              onRestore={onRestoreStartedBlocks}
              standings={standings}
            />
          )}
          <PlanBlockList
            blocks={blocks}
            level={level}
            libraryExercises={libraryExercises}
            onAddBlock={onAddBlock}
            onChange={onChange}
            onOpenBlock={onOpenBlock}
            problems={problemsByBlock(blocks, placeRefusals)}
            standings={standings}
          />
        </>
      )}
    </section>
  );
}
