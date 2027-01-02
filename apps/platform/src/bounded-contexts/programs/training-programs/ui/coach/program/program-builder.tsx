import {
  cn,
  useCalendarDayTimeZone,
  useIsDesktopViewport,
} from "~/shared/design-system/lib";
import { DeadEndPanel } from "~/shared/design-system/layout";
import { Sheet, SheetTrigger } from "~/shared/design-system/overlays";
import { PortalBackLink } from "~/shared/design-system/portal";
import { buttonVariants, SkipLink } from "~/shared/design-system/primitives";
import { ArrowRight, ListTree, Pencil } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { DndProvider } from "react-dnd";
import { TouchBackend } from "react-dnd-touch-backend";
import { Link } from "react-router";

import {
  coachClientFoodAllergensPath,
  coachClientPath,
} from "~/bounded-contexts/clients/public/paths";
import {
  programBuilderPath,
  programSetupPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import {
  BLOCK_TYPE_LABELS,
  blockTexts,
  isCardioTarget,
  LibraryPicks,
  NutritionWarnings,
  PublishRefusals,
  PublishWarnings,
  programWideTexts,
  textsToWrite,
  type LibraryPickRefusal,
  type Block,
  type BlockType,
  type CalendarDay,
  type CyclePhase,
  type LibraryExercise,
  type LibraryTarget,
  type MealSlot,
  type PublishSchedule,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import { calendarDayOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { ExerciseDetailProvider } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/exercise-detail";
import type { SidePanelPresentation } from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";

import { newBuilderId } from "./builder-editing";
import { AddBlockDialog } from "./add-block-dialog";
import { ChangedElsewhereDialog } from "./changed-elsewhere-dialog";
import type { CopySource, OpenMealPanel } from "./copy-wording";
import { DiscardDraftDialog } from "./discard-draft-dialog";
import type { FindingTarget } from "./draft-findings";
import { libraryLinkFooter } from "./exercise-library-link";
import {
  EditorAnnouncerProvider,
  useEditorAnnouncer,
} from "./editor-announcer";
import {
  EditorSectionContent,
  type SessionOpening,
} from "./editor-section-content";
import type { EditorMode } from "./editor-mode";
import type { EditorRailView } from "./editor-rail";
import {
  DAILY_TARGETS,
  MEAL_PLAN,
  OVERVIEW,
  sectionAnchorId,
  sectionFromHash,
  sectionHash,
  sectionInMode,
  sectionTitle,
  type EditorSection,
} from "./editor-section";
import {
  clientName,
  EditorTopBar,
  type BuilderClient,
  type TopBarSidePanel,
} from "./editor-top-bar";
import { LeaveWarning, useLeaveGuard } from "./leave-warning";
import { LibraryPanel } from "./library-panel";
import { MealPanel, placedNameOf } from "./meal-panel";
import { dayHeaderOf } from "./meal-week";
import { MealsPanel } from "./meals-panel";
import { PhaseExtrasPanel } from "./phase-extras-panel";
import { phaseWeeksOf } from "./phase-week";
import { PlaceHeadingContext } from "./place-heading";
import { PublishDialog } from "./publish-dialog";
import { openSessionIdOf } from "./block-workspace";
import { ProgramOutline } from "./program-outline";
import type { SaveState } from "./use-autosaved-draft";
import { hasEnded, type DatedPlan } from "./plan-standings";
import {
  useBuilderState,
  type BuilderState,
  type DraftView,
} from "./use-builder-state";
import {
  actionsTriggerIn,
  segmentActionsTrigger,
  usePendingFocus,
  type FocusTarget,
} from "./use-pending-focus";
import { useHydrated } from "./use-hydrated";
import { libraryPurpose, useLibraryPanel } from "./use-library-panel";

const EDITOR_ID = "editor";

// The server cannot see which section the address names, so the builder stays
// hidden while a section's anchor is the address's target and hydration has
// not opened that section yet.
const HIDDEN_UNTIL_SECTION_OPENS_CLASS =
  "[&:not([data-hydrated]):has(:target)]:invisible";
const DEAD_END_PAGE_CLASS =
  "min-h-screen bg-surface-page px-4 py-10 sm:px-6 lg:py-16";

export function builderDocumentTitle(
  placeTitle: string,
  client: BuilderClient,
  mode: EditorMode,
): string {
  const place = mode === "texts" ? `Texts · ${placeTitle}` : placeTitle;

  return `${place} · ${clientName(client)} | Evoa`;
}

export function builderPlaceTitle(
  view: ProgramDraftView,
  { hash, mode }: { hash: string; mode: EditorMode },
) {
  if (view.state === "no-program") return "No program yet";

  const { blocks } = view.content.plan;

  const section = sectionFromHash(hash, blocks) ?? OVERVIEW;

  return sectionTitle(sectionInMode(section, mode), blocks);
}

function rowsOf(block: Block) {
  return block.sessions.flatMap((session) => session.rows);
}

// While the changed-elsewhere dialog takes over from a closing dialog, focus
// stays on its Reload; otherwise it returns where the caller says.
function useReturnFocusUnlessChangedElsewhere(
  state: SaveState,
  target: () => HTMLElement | null,
): RefObject<HTMLElement | null> {
  const latest = useRef({ state, target });
  latest.current = { state, target };

  return useMemo(
    () => ({
      get current() {
        const focused = document.activeElement;
        if (latest.current.state !== "changed-elsewhere") {
          return latest.current.target();
        }

        return focused instanceof HTMLElement ? focused : null;
      },
    }),
    [],
  );
}

// A later draft is judged on the published plan's calendar; a draft of
// version 1 starts its plan on the publish day.
function publishScheduleOf(
  datedPlan: DatedPlan | null,
  today: CalendarDay,
): PublishSchedule {
  return datedPlan?.dating ?? { dayOne: today, today };
}

function useDraftFindings({
  draft,
  libraryExercises,
  standings,
  datedPlan,
  now,
  mealPlan,
  clientAllergens,
  foodAllergens,
}: BuilderState) {
  const { blocks } = draft.content.plan;
  const dailyCalories =
    draft.content.nutrition?.dailyTargets?.dailyCalories ?? null;
  const timeZone = useCalendarDayTimeZone();
  const exercisesById = useMemo(
    () => new Map(libraryExercises.map((exercise) => [exercise.id, exercise])),
    [libraryExercises],
  );

  const nutritionWarnings = useMemo(
    () =>
      NutritionWarnings.of({
        mealPlan,
        dailyCalories,
        clientAllergens,
        foodAllergens,
      }),
    [mealPlan, dailyCalories, clientAllergens, foodAllergens],
  );

  return useMemo(() => {
    const schedule = publishScheduleOf(datedPlan, calendarDayOf(now, timeZone));

    return {
      refusals: [
        ...(standings?.placeRefusals ?? []),
        ...PublishRefusals.contentOf(blocks, schedule),
      ],
      warnings: [
        ...PublishWarnings.of(blocks, { level: draft.level, exercisesById }),
        ...nutritionWarnings,
      ],
    };
  }, [
    blocks,
    draft.level,
    exercisesById,
    standings,
    datedPlan,
    now,
    timeZone,
    nutritionWarnings,
  ]);
}

function railViewOf(
  { mode, draft }: BuilderState,
  versionNumber: number,
): EditorRailView {
  if (mode === "structure") return { mode };
  const { blocks } = draft.content.plan;

  return {
    mode,
    toWrite: (section: EditorSection) => {
      if (section.kind !== "block") {
        return textsToWrite(draft, programWideTexts(draft, versionNumber));
      }
      const block = blocks.find((other) => other.id === section.blockId);

      return block ? textsToWrite(draft, blockTexts(block)) : 0;
    },
  };
}

/** The meal whose cell stays marked in the week: the open one, or the one being copied. */
function mealMarkedBy(shown: OpenMealPanel | null): MealSlot | null {
  if (shown?.kind === "meal") return shown.slot;
  if (shown?.kind === "copy" && shown.source.kind === "meal") {
    return shown.source.slot;
  }

  return null;
}

function dayCopiedBy(shown: OpenMealPanel | null): Weekday | null {
  return shown?.kind === "copy" && shown.source.kind === "day"
    ? shown.source.day
    : null;
}

/** The phase whose week stands in for the base week, and whether its extras are open beside it. */
type ShownPhase = { phase: CyclePhase; extrasOpen: boolean };

/** The day or placed food a finding shows the coach, until it has taken the focus. */
type Arrival = Extract<FindingTarget, { kind: "day" | "meal-item" }>;

function arrivalTargetOf(arrival: Arrival): HTMLElement | null {
  return arrival.kind === "day"
    ? dayHeaderOf(arrival.day)
    : placedNameOf(arrival);
}

/** Centred where there is room; a day's whole row, so the week also returns to its first meals. */
function bringIntoView(arrival: Arrival, target: HTMLElement) {
  if (arrival.kind === "day") {
    target.closest("tr")?.scrollIntoView({
      behavior: "instant",
      block: "center",
      inline: "start",
    });

    return;
  }
  target.scrollIntoView({ behavior: "instant", block: "center" });
}

type LateFocusOptions = {
  /** Holds the focus while the awaited place has yet to show. */
  placeHeading: RefObject<HTMLElement | null>;
  onMovedOn: () => void;
};

/** Gives the awaited place the focus once it shows, unless the coach moves the focus elsewhere first. */
function useLateFocus({
  placeHeading,
  onMovedOn,
}: LateFocusOptions): RefObject<FocusTarget | null> {
  const awaited = useRef<FocusTarget | null>(null);

  useEffect(() => {
    const target = awaited.current?.();
    if (!target) return;
    awaited.current = null;
    target.focus();
  });

  useEffect(() => {
    const moveOn = ({ target }: FocusEvent) => {
      if (!awaited.current || target === placeHeading.current) return;
      awaited.current = null;
      onMovedOn();
    };
    document.addEventListener("focusin", moveOn);

    return () => document.removeEventListener("focusin", moveOn);
  }, [placeHeading, onMovedOn]);

  return awaited;
}

/** A panel another part of the app puts beside the draft, in the library's place while it is open. */
type DraftSidePanel = TopBarSidePanel & {
  onClose: () => void;
  render: (presentation: SidePanelPresentation) => ReactNode;
};

type ProgramBuilderProps = { view: DraftView; sidePanel: DraftSidePanel };

function ProgramBuilder({ view, sidePanel }: ProgramBuilderProps) {
  const builder = useBuilderState(view);
  const { draft, saving, selected } = builder;
  const findings = useDraftFindings(builder);
  const leaveGuard = useLeaveGuard({
    builderPath: programBuilderPath(view.client.clientId),
    saving,
  });
  const libraryPicks = useMemo(
    () =>
      new LibraryPicks({
        newId: newBuilderId,
        libraryExercises: builder.libraryExercises,
        libraryEquipment: builder.libraryEquipment,
      }),
    [builder.libraryExercises, builder.libraryEquipment],
  );
  const panel = useLibraryPanel();
  const [mealsOpen, setMealsOpen] = useState(false);
  const mealsButton = useRef<HTMLButtonElement>(null);
  const [shownPhase, setShownPhase] = useState<ShownPhase | null>(null);
  const extrasButton = useRef<HTMLButtonElement>(null);
  const extrasTitle = useRef<HTMLDivElement>(null);
  const justOpenedExtras = useRef(false);
  const mealTitle = useRef<HTMLDivElement>(null);
  const justOpenedMealPanel = useRef<OpenMealPanel | null>(null);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const focusLater = usePendingFocus();
  const [openSessions, setOpenSessions] = useState<Record<string, string>>({});
  const [railOpen, setRailOpen] = useState(false);
  const isDesktop = useIsDesktopViewport();
  const [addingBlock, setAddingBlock] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  if (saving.state === "changed-elsewhere" && (publishing || discarding)) {
    setPublishing(false);
    setDiscarding(false);
  }
  const announce = useEditorAnnouncer();
  const main = useRef<HTMLElement>(null);
  const hydrated = useHydrated();
  const placeHeading = useRef<HTMLHeadingElement>(null);
  const focusHeadingOnClose = useRef(false);
  const publishButton = useRef<HTMLButtonElement>(null);
  const draftActionsButton = useRef<HTMLButtonElement>(null);
  const findingDestination = useRef<FocusTarget | null>(null);
  const forgetArrival = useCallback(() => setArrival(null), []);
  const lateDestination = useLateFocus({
    placeHeading,
    onMovedOn: forgetArrival,
  });
  const mealAwaitingList = useRef<MealSlot | null>(null);
  const foodAllergensAwaitList = useRef(false);
  const publishReturnFocus = useReturnFocusUnlessChangedElsewhere(
    saving.state,
    () =>
      findingDestination.current ? arriveAtFinding() : publishButton.current,
  );
  const discardReturnFocus = useReturnFocusUnlessChangedElsewhere(
    saving.state,
    () => draftActionsButton.current,
  );
  // Read as the dialog closes: the place heading remounts once the new block opens.
  const addDialogReturnFocus = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return focusHeadingOnClose.current ? placeHeading.current : null;
      },
    }),
    [],
  );
  const { blocks } = draft.content.plan;
  const placeKey = sectionHash(selected);
  const placeTitle = sectionTitle(selected, blocks);
  const block =
    selected.kind === "block"
      ? blocks.find((other) => other.id === selected.blockId)
      : undefined;
  const openSessionId = block && openSessionIdOf(block, openSessions[block.id]);
  const editsBlock =
    builder.mode === "structure" &&
    block !== undefined &&
    !hasEnded(builder.standings, blocks.indexOf(block));
  // The slot beside the draft holds one panel: the side panel while it is
  // open, the section's own otherwise, as the coach left it.
  const libraryShows = editsBlock && panel.visible && !sidePanel.open;
  const mealsShow =
    selected.kind === "meal-plan" && mealsOpen && !sidePanel.open;
  const shownMealPanel =
    selected.kind === "meal-plan" && !sidePanel.open ? builder.mealPanel : null;
  const { nutrition } = draft.content;
  const phaseWeeks = phaseWeeksOf({
    dailyTargets: nutrition?.dailyTargets,
    cyclePhases: nutrition?.cyclePhases,
    client: { ...view.cycle, gender: view.client.gender },
  });
  const shownWeek =
    (selected.kind === "meal-plan" &&
      phaseWeeks.find(({ phase }) => phase === shownPhase?.phase)) ||
    null;
  if (shownPhase && !shownWeek) setShownPhase(null);
  const extrasShow =
    shownWeek?.takesExtras === true &&
    shownPhase?.extrasOpen === true &&
    !sidePanel.open;
  const mealPanelClient = {
    firstName: view.client.firstName,
    allergens: view.clientAllergens,
  };
  const presentation: SidePanelPresentation = panel.isWide ? "pane" : "drawer";
  const sessionOpening: SessionOpening = {
    openSessionId,
    onOpenSession: (sessionId) =>
      block &&
      setOpenSessions((current) => ({ ...current, [block.id]: sessionId })),
    onOpenLibrary: openLibraryFor,
    libraryTarget: panel.panelTarget?.target ?? null,
  };

  useEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [placeKey]);

  useEffect(() => {
    document.title = builderDocumentTitle(
      placeTitle,
      view.client,
      builder.mode,
    );
  }, [placeTitle, view.client, builder.mode]);

  // A closing check-in form can render the builder once more before the meal or its copy shows, so the request waits for its own panel. One that only comes back into view leaves the focus alone.
  useEffect(() => {
    if (!shownMealPanel || shownMealPanel !== justOpenedMealPanel.current) {
      return;
    }
    justOpenedMealPanel.current = null;
    mealTitle.current?.focus();
  }, [shownMealPanel]);

  useEffect(() => {
    if (!extrasShow || !justOpenedExtras.current) return;
    justOpenedExtras.current = false;
    extrasTitle.current?.focus();
  }, [extrasShow]);

  // A layout effect: the meal's drawer gives the focus while effects run,
  // before a passive one would be listening.
  useLayoutEffect(() => {
    if (!arrival) return;
    const settle = ({ target }: FocusEvent) => {
      if (target !== arrivalTargetOf(arrival)) return;
      bringIntoView(arrival, target as HTMLElement);
      setArrival(null);
    };
    document.addEventListener("focusin", settle);

    return () => document.removeEventListener("focusin", settle);
  }, [arrival]);

  function openLibraryFor(target: LibraryTarget) {
    sidePanel.onClose();
    builder.closeMealPanel();
    panel.openFor(target);
  }

  function toggleLibrary() {
    if (!libraryShows) builder.closeMealPanel();
    if (!sidePanel.open) {
      panel.toggle();

      return;
    }
    sidePanel.onClose();
    panel.show();
  }

  function toggleMeals() {
    if (sidePanel.open) sidePanel.onClose();
    if (!mealsShow) builder.closeMealPanel();
    setMealsOpen(!mealsShow);
  }

  /** Also returns to the base week, the only week a meal or a day opens in. */
  function closePanelsBesideTheWeek() {
    if (sidePanel.open) sidePanel.onClose();
    setMealsOpen(false);
    setShownPhase(null);
    panel.close();
  }

  function openMealPanel(opened: OpenMealPanel) {
    closePanelsBesideTheWeek();
    setArrival(null);
    justOpenedMealPanel.current = opened;
    builder.openMealPanel(opened);
  }

  function openMealAt(slot: MealSlot) {
    openMealPanel({ kind: "meal", slot });
  }

  function openCopyOf(source: CopySource) {
    openMealPanel({ kind: "copy", source });
  }

  function closeMeals() {
    setMealsOpen(false);
    focusLater(() => mealsButton.current);
  }

  function showWeekOf(phase: CyclePhase | null) {
    setMealsOpen(false);
    builder.closeMealPanel();
    setShownPhase(phase && { phase, extrasOpen: false });
  }

  function toggleExtras() {
    if (!shownWeek) return;
    if (sidePanel.open) sidePanel.onClose();
    justOpenedExtras.current = !extrasShow;
    setShownPhase({ phase: shownWeek.phase, extrasOpen: !extrasShow });
  }

  function closeExtras() {
    setShownPhase((shown) => shown && { ...shown, extrasOpen: false });
    focusLater(() => extrasButton.current);
  }

  function addFromLibrary(
    exercise: LibraryExercise,
  ): LibraryPickRefusal | undefined {
    if (!block) return undefined;
    const target = panel.panelTarget?.target ?? null;
    const pick = { exercise, target, openSessionId };
    const refusal = libraryPicks.refusalFor(block, pick);
    if (refusal) return refusal;
    const picked = libraryPicks.blockWithLibraryPick(block, pick);
    builder.replaceBlock(picked);
    if (isCardioTarget(target)) {
      panel.finishTarget(() => segmentActionsTrigger(target.segmentId));

      return undefined;
    }
    const addedRow = rowsOf(picked).find(
      (row) => !rowsOf(block).some((other) => other.id === row.id),
    );
    panel.finishTarget(
      addedRow && (() => actionsTriggerIn(`[data-row-id="${addedRow.id}"]`)),
    );

    return undefined;
  }

  function addBlock(type: BlockType, weeks: number) {
    focusHeadingOnClose.current = true;
    setAddingBlock(false);
    builder.addBlock(type, weeks);
    announce(
      `${BLOCK_TYPE_LABELS[type]} block added as block ${blocks.length + 1}`,
    );
  }

  function startPublishing() {
    findingDestination.current = null;
    setPublishing(true);
  }

  function openBlockOf({
    blockId,
    sessionId,
  }: Extract<FindingTarget, { kind: "block" }>) {
    if (sessionId !== undefined) {
      setOpenSessions((current) => ({ ...current, [blockId]: sessionId }));
    }
    builder.openInStructure({ kind: "block", blockId });
  }

  // The meal's panel waits for the list to close and leaves the focus to it,
  // unlike one she opens from the week.
  function showMealOf(slot: MealSlot) {
    builder.openInStructure(MEAL_PLAN);
    closePanelsBesideTheWeek();
    mealAwaitingList.current = slot;
  }

  function arriveAt(shown: Arrival) {
    findingDestination.current = () => arrivalTargetOf(shown);
    setArrival(shown);
  }

  function openFinding(target: FindingTarget) {
    findingDestination.current = () => placeHeading.current;
    lateDestination.current = null;
    mealAwaitingList.current = null;
    foodAllergensAwaitList.current = false;
    setArrival(null);
    switch (target.kind) {
      case "block":
        openBlockOf(target);
        break;
      case "meal":
        showMealOf(target.slot);
        findingDestination.current = () => mealTitle.current;
        break;
      case "day":
        builder.openInStructure(MEAL_PLAN);
        closePanelsBesideTheWeek();
        builder.closeMealPanel();
        arriveAt(target);
        break;
      case "meal-item":
        showMealOf(target.slot);
        arriveAt(target);
        break;
      case "client-allergens":
        foodAllergensAwaitList.current = true;
        break;
    }
  }

  // Runs once the list has closed. A panel that opened sooner would sit on top
  // of a list still leaving, as would the question about unsaved changes, and
  // the page under a closing dialog is hidden from assistive technology until
  // then.
  function arriveAtFinding(): HTMLElement | null {
    const slot = mealAwaitingList.current;
    mealAwaitingList.current = null;
    if (slot) flushSync(() => builder.openMealPanel({ kind: "meal", slot }));
    if (foodAllergensAwaitList.current) {
      foodAllergensAwaitList.current = false;
      void leaveGuard.leaveFor({
        to: coachClientFoodAllergensPath(view.client.clientId),
        returnFocusTo: placeHeading,
      });
    }

    const destination = findingDestination.current?.();
    if (destination) return destination;
    lateDestination.current = findingDestination.current;

    return placeHeading.current;
  }

  function startAddingBlock() {
    setRailOpen(false);
    focusHeadingOnClose.current = false;
    setAddingBlock(true);
  }

  return (
    <Sheet onOpenChange={setRailOpen} open={railOpen && !isDesktop}>
      <PlaceHeadingContext.Provider value={placeHeading}>
        <div
          className={cn(
            "fixed inset-0 z-50 flex flex-col bg-surface-subtle",
            HIDDEN_UNTIL_SECTION_OPENS_CLASS,
          )}
          data-hydrated={hydrated ? "" : undefined}
        >
          {blocks.map((block) => (
            <span
              hidden
              id={sectionAnchorId({ kind: "block", blockId: block.id })}
              key={block.id}
            />
          ))}
          <span hidden id={sectionAnchorId(DAILY_TARGETS)} />
          <span hidden id={sectionAnchorId(MEAL_PLAN)} />
          <SkipLink targetId={EDITOR_ID}>Skip to editor</SkipLink>
          <EditorTopBar
            basedOn={view.publishedPlan}
            client={view.client}
            clientProfile={view.clientProfile}
            coachingEnded={view.coachingEnded}
            discard={{
              onDiscard: () => setDiscarding(true),
              menuTrigger: draftActionsButton,
            }}
            library={
              editsBlock
                ? { open: libraryShows, onToggle: toggleLibrary }
                : null
            }
            onOverview={
              selected.kind === "plan"
                ? null
                : () => builder.select({ kind: "plan" })
            }
            placeHeading={placeHeading}
            placeTitle={placeTitle}
            publish={{
              now: builder.now,
              opensAt: view.publishOpensAt,
              onPublish: startPublishing,
              button: publishButton,
            }}
            review={{
              ...findings,
              blocks,
              onOpenFinding: openFinding,
              arriveAtFinding,
              onRestore: builder.restoreStartedBlocks,
            }}
            railToggle={
              <SheetTrigger
                aria-label="Program sections"
                className={cn(
                  buttonVariants({ size: "icon-sm", variant: "ghost" }),
                  "lg:hidden",
                )}
              >
                <ListTree size={20} />
              </SheetTrigger>
            }
            saving={saving}
            sidePanel={sidePanel}
            versionNumber={view.versionNumber}
          />
          <div className="flex min-h-0 flex-1 flex-row gap-0">
            <ProgramOutline
              blocks={blocks}
              clientId={view.client.clientId}
              onAddBlock={startAddingBlock}
              onSelect={(section) => {
                builder.select(section);
                setRailOpen(false);
              }}
              selected={selected}
              standings={builder.standings}
              view={railViewOf(builder, view.versionNumber)}
            />
            <main
              aria-label="Program editor"
              className="min-w-0 flex-1 overflow-y-auto bg-surface-page p-4 [overflow-anchor:none] focus:outline-none lg:p-6"
              id={EDITOR_ID}
              ref={main}
              tabIndex={-1}
            >
              <div className="mx-auto w-full max-w-5xl flex-none">
                <EditorSectionContent
                  builder={builder}
                  libraryPicks={libraryPicks}
                  mealsPanel={{
                    open: mealsShow,
                    onToggle: toggleMeals,
                    button: mealsButton,
                  }}
                  mealOpening={{
                    openMeal: mealMarkedBy(shownMealPanel),
                    onOpenMeal: openMealAt,
                    copiedDay: dayCopiedBy(shownMealPanel),
                    onCopyDay: (day) => openCopyOf({ kind: "day", day }),
                  }}
                  onAddBlock={startAddingBlock}
                  phaseView={{
                    weeks: phaseWeeks,
                    shown: shownWeek,
                    onShow: showWeekOf,
                    extrasPanel: {
                      open: extrasShow,
                      onToggle: toggleExtras,
                      button: extrasButton,
                    },
                  }}
                  sessionOpening={sessionOpening}
                  view={view}
                />
              </div>
            </main>
            {block && libraryShows && (
              <LibraryPanel
                libraryEquipment={builder.libraryEquipment}
                libraryExercises={builder.libraryExercises}
                onAdd={addFromLibrary}
                onClose={panel.close}
                onDrawerCloseAutoFocus={panel.focusAfterDrawerCloses}
                presentation={presentation}
                purpose={libraryPurpose(
                  block,
                  panel.panelTarget,
                  builder.libraryExercises,
                )}
                searchRef={panel.search}
              />
            )}
            {mealsShow && (
              <MealsPanel
                changeNewsOf={builder.mealPlanChangeNewsOf}
                mealPlan={builder.mealPlan}
                onChange={builder.updateMealPlan}
                onClose={closeMeals}
                presentation={presentation}
              />
            )}
            {shownMealPanel && (
              <MealPanel
                arrival={arrival?.kind === "meal-item" ? arrival : null}
                changeNewsOf={builder.mealPlanChangeNewsOf}
                client={mealPanelClient}
                dailyTargets={nutrition?.dailyTargets}
                mealPlan={builder.mealPlan}
                nutritionLibrary={builder.nutritionLibrary}
                onChange={builder.updateMealPlan}
                onClose={builder.closeMealPanel}
                onOpenCopy={openCopyOf}
                onOpenMeal={openMealAt}
                open={shownMealPanel}
                presentation={presentation}
                titleRef={mealTitle}
              />
            )}
            {extrasShow && (
              <PhaseExtrasPanel
                baseCalories={nutrition?.dailyTargets?.dailyCalories ?? null}
                changeNewsOf={builder.mealPlanChangeNewsOf}
                client={mealPanelClient}
                mealPlan={builder.mealPlan}
                nutritionLibrary={builder.nutritionLibrary}
                onChange={builder.updateMealPlan}
                onClose={closeExtras}
                phaseWeek={shownWeek}
                presentation={presentation}
                titleRef={extrasTitle}
              />
            )}
            {sidePanel.open && sidePanel.render(presentation)}
          </div>
          <AddBlockDialog
            lastBlock={blocks.at(-1)}
            onAdd={addBlock}
            onOpenChange={setAddingBlock}
            open={addingBlock}
            returnFocusTo={addDialogReturnFocus}
          />
          <PublishDialog
            draft={{
              clientId: view.client.clientId,
              firstName: view.client.firstName,
              gender: view.client.gender,
              versionNumber: view.versionNumber,
              blocks,
            }}
            findings={findings}
            onOpenChange={setPublishing}
            onOpenFinding={openFinding}
            onRefused={builder.replaceNow}
            onRestore={builder.restoreStartedBlocks}
            open={publishing}
            returnFocusTo={publishReturnFocus}
            saving={saving}
          />
          <DiscardDraftDialog
            basedOnVersion={view.publishedPlan?.versionNumber}
            clientId={view.client.clientId}
            onOpenChange={setDiscarding}
            open={discarding}
            returnFocusTo={discardReturnFocus}
            saving={saving}
          />
          <ChangedElsewhereDialog
            onReload={saving.reload}
            open={saving.state === "changed-elsewhere"}
            returnFocusTo={placeHeading}
          />
          <LeaveWarning {...leaveGuard.warning} />
        </div>
      </PlaceHeadingContext.Provider>
    </Sheet>
  );
}

type NoProgramView = Extract<ProgramDraftView, { state: "no-program" }>;

function NoProgramYet({ view }: { view: NoProgramView }) {
  const { client } = view;

  return (
    <main aria-label="Program editor" className={DEAD_END_PAGE_CLASS}>
      <div className="mx-auto w-full max-w-xl">
        <PortalBackLink
          navigationLabel="Back to the client"
          to={coachClientPath(client.clientId)}
        >
          Back to {clientName(client)}
        </PortalBackLink>
        <DeadEndPanel
          action={
            <Link
              className={buttonVariants({ size: "md" })}
              to={programSetupPath(client.clientId)}
            >
              Set up program
              <ArrowRight aria-hidden="true" />
            </Link>
          }
          announcement="none"
          description="There is no draft to edit yet. Set up the program to start its first version."
          icon={<Pencil aria-hidden="true" size={36} />}
          title="No program yet"
        />
      </div>
    </main>
  );
}

type ProgramBuilderViewProps = {
  view: ProgramDraftView;
  sidePanel: DraftSidePanel;
};

export function ProgramBuilderView({
  view,
  sidePanel,
}: ProgramBuilderViewProps) {
  if (view.state === "no-program") return <NoProgramYet view={view} />;

  return (
    <DndProvider backend={TouchBackend} options={{ enableMouseEvents: true }}>
      <EditorAnnouncerProvider>
        <ExerciseDetailProvider footer={libraryLinkFooter}>
          <ProgramBuilder sidePanel={sidePanel} view={view} />
        </ExerciseDetailProvider>
      </EditorAnnouncerProvider>
    </DndProvider>
  );
}
