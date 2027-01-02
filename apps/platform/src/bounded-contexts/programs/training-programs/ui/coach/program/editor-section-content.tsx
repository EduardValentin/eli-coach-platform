import { buttonVariants } from "~/shared/design-system/primitives";
import { ArrowRight } from "lucide-react";
import { Link, useLocation } from "react-router";

import {
  WeightSuggestion,
  type LibraryPicks,
  type LibraryTarget,
  type MealSlot,
  type NewWeight,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BlockWorkspace } from "./block-workspace";
import { DailyTargetsPage } from "./daily-targets";
import { modeLocation } from "./editor-mode";
import { OVERVIEW, sectionHash } from "./editor-section";
import { EndedBlock } from "./ended-block";
import {
  MealPlanPage,
  type MealsPanelToggle,
  type PhaseView,
} from "./meal-plan-page";
import { RefitNotices } from "./nutrition-notices";
import { PlanOverview } from "./plan-overview";
import { ProgramSettings, PublishedProgramSettings } from "./program-settings";
import { hasEnded } from "./plan-standings";
import { TextsWorkspace } from "./texts-workspace";
import { type BuilderState, type DraftView } from "./use-builder-state";

export type SessionOpening = {
  openSessionId: string | undefined;
  onOpenSession: (sessionId: string) => void;
  onOpenLibrary: (target: LibraryTarget) => void;
  libraryTarget: LibraryTarget | null;
};

/** The meal whose panel is on screen or the day being copied, and how each opens from the week. */
type MealOpening = {
  openMeal: MealSlot | null;
  onOpenMeal: (slot: MealSlot) => void;
  copiedDay: Weekday | null;
  onCopyDay: (day: Weekday) => void;
};

type EditorSectionContentProps = {
  builder: BuilderState;
  view: DraftView;
  libraryPicks: LibraryPicks;
  sessionOpening: SessionOpening;
  mealsPanel: MealsPanelToggle;
  mealOpening: MealOpening;
  phaseView: PhaseView;
  onAddBlock: () => void;
};

/** None once the draft changed elsewhere, so its dialog gives way to the one that says so. */
function newWeightIn(
  { draft, saving }: BuilderState,
  { nutritionFacts }: DraftView,
): NewWeight | null {
  return saving.state === "changed-elsewhere"
    ? null
    : WeightSuggestion.newWeightOf(draft.content.nutrition, nutritionFacts);
}

/** None while nothing stands, so the page leaves out the stack. None once the draft changed elsewhere, as with a new weight. */
function refitNoticesIn(builder: BuilderState) {
  const { refitOffer, refitUndo, saving } = builder;
  if (saving.state === "changed-elsewhere") return null;
  if (!refitOffer && !refitUndo) return null;

  return (
    <RefitNotices
      mealPlan={builder.mealPlan}
      offer={refitOffer}
      onDismiss={builder.dismissRefit}
      onRefit={builder.refitWeek}
      onUndo={builder.undoRefit}
      undo={refitUndo}
    />
  );
}

function ContinueToTexts({ clientId }: { clientId: string }) {
  const { search } = useLocation();

  return (
    <div className="flex justify-end">
      <Link
        className={buttonVariants({ size: "sm", variant: "outline" })}
        to={modeLocation("texts", {
          clientId,
          search,
          hash: sectionHash(OVERVIEW),
        })}
      >
        Continue to texts
        <ArrowRight aria-hidden="true" size={16} />
      </Link>
    </div>
  );
}

export function EditorSectionContent(props: EditorSectionContentProps) {
  const { builder, view } = props;
  const { selected } = builder;

  if (builder.mode === "texts") {
    return <TextsWorkspace builder={builder} view={view} />;
  }
  if (selected.kind !== "block") return <StructureSection {...props} />;
  const isLastBlock =
    builder.draft.content.plan.blocks.at(-1)?.id === selected.blockId;

  return (
    <div className="grid gap-6">
      <StructureSection {...props} />
      {isLastBlock && <ContinueToTexts clientId={view.client.clientId} />}
    </div>
  );
}

function StructureSection({
  builder,
  view,
  libraryPicks,
  sessionOpening,
  mealsPanel,
  mealOpening,
  phaseView,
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

  if (selected.kind === "daily-targets") {
    const newWeight = newWeightIn(builder, view);

    return (
      <DailyTargetsPage
        client={view.client}
        cycle={view.cycle}
        cyclePhases={draft.content.nutrition?.cyclePhases}
        facts={view.nutritionFacts}
        newWeight={newWeight}
        notices={refitNoticesIn(builder)}
        onChange={(targets) => builder.updateDailyTargets(() => targets)}
        ownFormulas={view.ownFormulas}
        onCyclePhasesChange={(cyclePhases) =>
          builder.updateCyclePhases(() => cyclePhases)
        }
        onDismissWeight={() => {
          if (newWeight) builder.dismissWeight(newWeight);
        }}
        stored={draft.content.nutrition?.dailyTargets}
      />
    );
  }

  if (selected.kind === "meal-plan") {
    return (
      <MealPlanPage
        copiedDay={mealOpening.copiedDay}
        dailyTargets={draft.content.nutrition?.dailyTargets}
        mealPlan={builder.mealPlan}
        mealsPanel={mealsPanel}
        notices={refitNoticesIn(builder)}
        onCopyDay={mealOpening.onCopyDay}
        onOpenMeal={mealOpening.onOpenMeal}
        openMeal={mealOpening.openMeal}
        phaseView={phaseView}
      />
    );
  }

  const index = blocks.findIndex((block) => block.id === selected.blockId);
  const block = blocks[index];
  const { standings, datedPlan } = builder;

  if (standings && datedPlan && hasEnded(standings, index)) {
    return (
      <EndedBlock
        blocks={blocks}
        dated={datedPlan}
        index={index}
        key={block.id}
        onRemove={() => builder.removeBlock(block.id)}
        reading={{
          content: draft.content,
          guideTexts: draft.guideTexts,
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
      dayOne={builder.dayOne}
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
