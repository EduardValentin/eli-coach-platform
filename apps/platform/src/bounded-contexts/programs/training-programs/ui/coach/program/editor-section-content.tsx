import type {
  LibraryPicks,
  LibraryTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BlockWorkspace } from "./block-workspace";
import { EndedBlock } from "./ended-block";
import { PlanOverview } from "./plan-overview";
import { ProgramSettings, PublishedProgramSettings } from "./program-settings";
import { hasEnded } from "./plan-standings";
import { type BuilderState } from "./use-builder-state";

export type SessionOpening = {
  openSessionId: string | undefined;
  onOpenSession: (sessionId: string) => void;
  onOpenLibrary: (target: LibraryTarget) => void;
  libraryTarget: LibraryTarget | null;
};

type EditorSectionContentProps = {
  builder: BuilderState;
  libraryPicks: LibraryPicks;
  sessionOpening: SessionOpening;
  onAddBlock: () => void;
};

export function EditorSectionContent({
  builder,
  libraryPicks,
  sessionOpening,
  onAddBlock,
}: EditorSectionContentProps) {
  const { draft, selected } = builder;
  const { blocks } = draft.content.plan;

  if (selected.kind === "plan") {
    return (
      <PlanOverview
        content={draft.content}
        level={draft.level}
        libraryExercises={builder.libraryExercises}
        onAddBlock={onAddBlock}
        onChange={builder.updateBlocks}
        onOpenBlock={(blockId) => builder.select({ kind: "block", blockId })}
        onRestoreStartedBlocks={builder.restoreStartedBlocks}
        onUseSuggestion={builder.applySuggestion}
        settings={
          builder.standings ? (
            <PublishedProgramSettings
              language={draft.language}
              level={draft.level}
            />
          ) : (
            <ProgramSettings
              language={draft.language}
              level={draft.level}
              onChange={builder.changeSettings}
            />
          )
        }
        standings={builder.standings}
      />
    );
  }

  const index = blocks.findIndex((block) => block.id === selected.blockId);
  const block = blocks[index];
  const { standings, planUnderWay } = builder;

  if (standings && planUnderWay && hasEnded(standings, index)) {
    return (
      <EndedBlock
        blocks={blocks}
        dated={planUnderWay}
        header={{
          onChange: builder.replaceBlock,
          onRemove: () => builder.removeBlock(block.id),
        }}
        index={index}
        key={block.id}
        reading={{
          content: draft.content,
          language: draft.language,
          level: draft.level,
          libraryExercises: builder.libraryExercises,
        }}
        underWay={{ place: standings.places[index], client: standings.client }}
      />
    );
  }

  return (
    <BlockWorkspace
      block={block}
      blockIndex={index}
      blocks={blocks}
      language={draft.language}
      level={draft.level}
      libraryEquipment={builder.libraryEquipment}
      libraryExercises={builder.libraryExercises}
      libraryPicks={libraryPicks}
      libraryTarget={sessionOpening.libraryTarget}
      onChange={builder.replaceBlock}
      onOpenLibrary={sessionOpening.onOpenLibrary}
      onOpenSession={sessionOpening.onOpenSession}
      onRemove={() => builder.removeBlock(block.id)}
      openSessionId={sessionOpening.openSessionId}
      underWay={
        builder.standings && {
          place: builder.standings.places[index],
          client: builder.standings.client,
        }
      }
    />
  );
}
