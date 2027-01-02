import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import { pageFocusAction, toast } from "~/shared/design-system/toast";

import type {
  ProgramDraftView,
  PublishedPlanView,
} from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  MealFilling,
  MealSuggestion,
  PlanCalendar,
  PlanUnderWay,
  ProgramSuggestions,
  WeekRefit,
  WeightSuggestion,
  textOf,
  textsInLanguage,
  withStandardText,
  withText,
  type Block,
  type BlockSetup,
  type BlockType,
  type CyclePhaseTargets,
  type DailyTargets,
  type MealPlan,
  type NewWeight,
  type PlaceRefusal,
  type ProgramContent,
  type ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { calendarDayOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { newBuilderId } from "./builder-editing";
import type { OpenMealPanel } from "./copy-wording";
import {
  OVERVIEW,
  sectionFromHash,
  sectionHash,
  sectionInMode,
  type EditorSection,
} from "./editor-section";
import { useEditorAnnouncer } from "./editor-announcer";
import { modeLocation, modeOfPath } from "./editor-mode";
import type { BlocksUpdate } from "./plan-block-list";
import { blockIdOf } from "./place-refusals";
import type { SettingsPatch } from "./program-settings";
import {
  useAutosavedDraft,
  type BuilderDraft,
  type SaveState,
} from "./use-autosaved-draft";
import type { DatedPlan, PlanDating, PlanStandings } from "./plan-standings";
import { useHydrated } from "./use-hydrated";

export type DraftView = Extract<ProgramDraftView, { state: "draft" }>;

type Nutrition = NonNullable<ProgramContent["nutrition"]>;

/** What a refit replaced, kept only in the builder so Undo can put it back. */
type RefitUndo = {
  to: number;
  before: Pick<Nutrition, "mealPlan" | "refitFromCalories">;
};

function planDatingOf(
  published: PublishedPlanView,
  now: string,
  timeZone: string,
): PlanDating {
  return {
    dayOne: calendarDayOf(published.dayOne, timeZone),
    today: calendarDayOf(now, timeZone),
  };
}

// The publish request sends the same browser time zone, so the builder and
// the server judge the same day.
function useDatedPlan(view: DraftView, now: string): DatedPlan | null {
  const timeZone = useCalendarDayTimeZone();
  const { publishedPlan } = view;

  return useMemo(() => {
    if (!publishedPlan) return null;
    const dating = planDatingOf(publishedPlan, now, timeZone);
    const plan = PlanUnderWay.on(
      { blocks: publishedPlan.blocks, dayOne: dating.dayOne },
      dating.today,
    );
    const calendar = PlanCalendar.of(
      dating.dayOne,
      publishedPlan.blocks.map((block) => block.weeks),
    );

    return { plan, dating, calendar };
  }, [publishedPlan, now, timeZone]);
}

function refusalsNaming(
  refusals: readonly PlaceRefusal[],
  block: Block,
): PlaceRefusal[] {
  return refusals.filter((refusal) => blockIdOf(refusal) === block.id);
}

// A block that is not upcoming is the first draft block of its origin, the
// only one the plan's started-block answers are about.
function standingsOf(
  plan: PlanUnderWay,
  blocks: readonly Block[],
): Pick<PlanStandings, "places" | "firstFreePlace" | "placeRefusals"> {
  const placeRefusals = plan.placeRefusalsOf(blocks);

  return {
    firstFreePlace: plan.firstFreePlace(blocks),
    placeRefusals,
    places: blocks.map((block, index) => {
      const standing = plan.standingOf(blocks, index);
      const refusals = refusalsNaming(placeRefusals, block);
      if (standing.status === "upcoming") {
        return { standing, weeksFloor: null, refusesDeload: false, refusals };
      }

      return {
        standing,
        weeksFloor: plan.weeksFloorOf(block),
        refusesDeload: plan.refusesDeloadFor(block),
        refusals,
      };
    }),
  };
}

function defaultSection(
  plan: PlanUnderWay | null,
  blocks: readonly Block[],
): EditorSection {
  const current = plan?.currentBlockOf(blocks);

  return current ? { kind: "block", blockId: current.id } : OVERVIEW;
}

function canStayOpen(plan: MealPlan, panel: OpenMealPanel): boolean {
  if (panel.kind === "meal") {
    return plan.meals.some((meal) => meal.id === panel.slot.mealId);
  }

  const { source } = panel;

  return source.kind === "meal"
    ? MealFilling.itemsOf(plan, source.slot).length > 0
    : MealFilling.mealsHeldOn(plan, source.day).length > 0;
}

function blockSetupOf(view: DraftView, draft: BuilderDraft): BlockSetup {
  return { ...view.startingBlockSetup, language: draft.language };
}

function withSettings(draft: BuilderDraft, patch: SettingsPatch): BuilderDraft {
  const texts = patch.language ? textsInLanguage(draft, patch.language) : draft;

  return { ...texts, ...patch };
}

const RESET_NOTICE_MS = 6000;

type ResetNotice = { undo: () => void };

function dismissAll(notices: Set<string | number>) {
  for (const id of notices) toast.dismiss(id);
  notices.clear();
}

/** Undo is offered only while the draft can still take it: the notices close when the builder goes and when the draft has changed elsewhere. */
function useResetNotices(saveState: SaveState) {
  const opened = useRef(new Set<string | number>());

  useEffect(() => {
    if (saveState === "changed-elsewhere") dismissAll(opened.current);
  }, [saveState]);

  useEffect(() => {
    const notices = opened.current;

    return () => dismissAll(notices);
  }, []);

  return function show({ undo }: ResetNotice) {
    const id = toast.success("Standard text restored", {
      duration: RESET_NOTICE_MS,
      action: pageFocusAction({ label: "Undo", onSelect: undo }),
      onDismiss: () => opened.current.delete(id),
      onAutoClose: () => opened.current.delete(id),
    });
    opened.current.add(id);
  };
}

export function useBuilderState(view: DraftView) {
  const { draft, change, saving } = useAutosavedDraft({
    clientId: view.client.clientId,
    content: view.content,
    guideTexts: view.guideTexts,
    changeNote: view.changeNote,
    level: view.level,
    language: view.language,
    updatedAt: view.updatedAt,
  });
  const showResetNotice = useResetNotices(saving.state);
  const location = useLocation();
  const mode = modeOfPath(location.pathname);
  const hydrated = useHydrated();
  const [now, replaceNow] = useState(view.now);
  const announce = useEditorAnnouncer();
  const datedPlan = useDatedPlan(view, now);
  const navigate = useNavigate();
  const programSuggestions = useMemo(
    () =>
      new ProgramSuggestions({
        libraryExercises: view.libraryExercises,
        newId: newBuilderId,
      }),
    [view.libraryExercises],
  );
  const { blocks } = draft.content.plan;
  const [suggestedMealPlan] = useState(() =>
    new MealSuggestion({ newId: newBuilderId }).mealsFor(
      view.nutritionFacts.mealHabits,
    ),
  );
  const mealPlanOf = ({ content }: BuilderDraft) =>
    content.nutrition?.mealPlan ?? suggestedMealPlan;
  const mealPlan = mealPlanOf(draft);
  const [mealPanel, setMealPanel] = useState<OpenMealPanel | null>(null);
  if (mealPanel && !canStayOpen(mealPlan, mealPanel)) {
    setMealPanel(null);
  }
  const refitOffer = WeekRefit.offerOf(draft.content.nutrition);
  const [refitUndo, setRefitUndo] = useState<RefitUndo | null>(null);
  // The meals it holds belong to a draft that no longer counts.
  if (refitUndo && saving.state === "changed-elsewhere") {
    setRefitUndo(null);
  }
  // A builder that opened by default stays where it is when a restore brings
  // back the block she is in.
  const [heldSection, setHeldSection] = useState<EditorSection | null>(null);
  const opening =
    heldSection ?? defaultSection(datedPlan?.plan ?? null, blocks);
  // The server cannot see the address's hash, so hydration starts on the
  // section the builder opens on and follows the hash once hydrated.
  const selected = sectionInMode(
    (hydrated && sectionFromHash(location.hash, blocks)) || opening,
    mode,
  );
  const { client } = view;
  const standings: PlanStandings | undefined = useMemo(
    () =>
      datedPlan
        ? {
            ...standingsOf(datedPlan.plan, blocks),
            dating: datedPlan.dating,
            client,
          }
        : undefined,
    [datedPlan, blocks, client],
  );

  function select(section: EditorSection) {
    navigate(
      { search: location.search, hash: sectionHash(section) },
      { replace: true },
    );
  }

  function openInStructure(section: EditorSection) {
    navigate(
      modeLocation("structure", {
        clientId: view.client.clientId,
        search: location.search,
        hash: sectionHash(section),
      }),
      { replace: mode === "structure" },
    );
  }

  function writeText(target: ProgramTextTarget, text: string) {
    change((current) => withText(current, target, text));
  }

  function resetText(target: ProgramTextTarget, onUndone: () => void) {
    const kept = textOf(draft, target);
    change((current) => withStandardText(current, target));
    showResetNotice({
      undo: () => {
        writeText(target, kept);
        onUndone();
      },
    });
  }

  function updateBlocks(update: BlocksUpdate) {
    change((current) => ({
      ...current,
      content: {
        ...current.content,
        plan: { blocks: update(current.content.plan.blocks) },
      },
    }));
  }

  function changeNutrition(update: (current: Nutrition) => Nutrition) {
    change((current) => ({
      ...current,
      content: {
        ...current.content,
        nutrition: update(current.content.nutrition ?? {}),
      },
    }));
  }

  function updateDailyTargets(
    update: (current: DailyTargets | undefined) => DailyTargets,
  ) {
    const withTargets = (current: Nutrition) =>
      WeekRefit.afterTargetsChange(current, {
        ...current,
        dailyTargets: update(current.dailyTargets),
      });
    const offered = refitOffer !== null;
    const offeredNext =
      WeekRefit.offerOf(withTargets(draft.content.nutrition ?? {})) !== null;
    changeNutrition(withTargets);
    if (offeredNext && !offered) announce("Refit the week offered");
    if (offered && !offeredNext) announce("Refit the week no longer offered");
  }

  function dismissWeight(weight: NewWeight) {
    changeNutrition((current) => WeightSuggestion.dismissed(current, weight));
  }

  function refitWeek() {
    const nutrition = draft.content.nutrition;
    const offer = WeekRefit.offerOf(nutrition);
    if (!nutrition || !offer) return;
    setRefitUndo({
      to: offer.to,
      before: {
        mealPlan: nutrition.mealPlan,
        refitFromCalories: nutrition.refitFromCalories,
      },
    });
    changeNutrition(WeekRefit.applied);
  }

  function undoRefit() {
    if (!refitUndo) return;
    const { before } = refitUndo;
    setRefitUndo(null);
    changeNutrition((current) => ({ ...current, ...before }));
  }

  function dismissRefit() {
    changeNutrition(WeekRefit.withoutOffer);
  }

  function updateCyclePhases(
    update: (current: CyclePhaseTargets | undefined) => CyclePhaseTargets,
  ) {
    changeNutrition((current) => ({
      ...current,
      cyclePhases: update(current.cyclePhases),
    }));
  }

  function withMealPlan(
    current: BuilderDraft,
    update: (current: MealPlan) => MealPlan,
  ): Nutrition {
    return WeekRefit.afterMealPlanChange({
      ...current.content.nutrition,
      mealPlan: update(mealPlanOf(current)),
    });
  }

  function updateMealPlan(update: (current: MealPlan) => MealPlan) {
    setRefitUndo(null);
    change((current) => ({
      ...current,
      content: {
        ...current.content,
        nutrition: withMealPlan(current, update),
      },
    }));
  }

  function mealPlanChangeNewsOf(
    update: (current: MealPlan) => MealPlan,
  ): string[] {
    const news: string[] = [];
    if (refitUndo) news.push("Refit can no longer be undone");
    if (refitOffer && !WeekRefit.offerOf(withMealPlan(draft, update))) {
      news.push("Refit the week no longer offered");
    }

    return news;
  }

  function changeSettings(patch: SettingsPatch) {
    change((current) => withSettings(current, patch));
  }

  function replaceBlock(block: Block) {
    updateBlocks((current) =>
      current.map((other) => (other.id === block.id ? block : other)),
    );
  }

  function addBlock(type: BlockType, weeks: number) {
    const block = programSuggestions.newBlock(type, weeks, {
      setup: { ...blockSetupOf(view, draft), level: draft.level },
      previous: blocks.at(-1),
    });
    updateBlocks((current) => [...current, block]);
    select({ kind: "block", blockId: block.id });
  }

  function removeBlock(blockId: string) {
    updateBlocks((current) => current.filter((block) => block.id !== blockId));
    select(OVERVIEW);
  }

  function restoreStartedBlocks() {
    if (!datedPlan) return;
    setHeldSection(selected);
    updateBlocks((current) => datedPlan.plan.restored(current));
    announce("Started blocks restored");
  }

  function applySuggestion() {
    const suggested = programSuggestions.initialContent({
      ...blockSetupOf(view, draft),
      level: draft.level,
    });
    updateBlocks(() => suggested.plan.blocks);
  }

  return {
    draft,
    dayOne: view.dayOne,
    libraryEquipment: view.libraryEquipment,
    libraryExercises: view.libraryExercises,
    saving,
    mode,
    selected,
    now,
    replaceNow,
    standings,
    datedPlan,
    select,
    openInStructure,
    writeText,
    resetText,
    updateBlocks,
    updateDailyTargets,
    dismissWeight,
    refitOffer,
    refitUndo: refitUndo && { to: refitUndo.to },
    refitWeek,
    undoRefit,
    dismissRefit,
    updateCyclePhases,
    mealPlan,
    mealPlanChangeNewsOf,
    updateMealPlan,
    nutritionLibrary: view.nutritionLibrary,
    clientAllergens: view.clientAllergens,
    foodAllergens: view.foodAllergens,
    mealPanel,
    openMealPanel: (panel: OpenMealPanel) => setMealPanel(panel),
    closeMealPanel: () => setMealPanel(null),
    changeSettings,
    replaceBlock,
    addBlock,
    removeBlock,
    restoreStartedBlocks,
    applySuggestion,
  };
}

export type BuilderState = ReturnType<typeof useBuilderState>;
