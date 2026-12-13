import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { useCalendarDayTimeZone } from "~/shared/design-system/lib";

import type {
  ProgramDraftView,
  PublishedPlanView,
} from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  PlanCalendar,
  PlanUnderWay,
  ProgramSuggestions,
  type Block,
  type BlockSetup,
  type BlockStanding,
  type BlockType,
  type CalendarDay,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { calendarDayOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { newBuilderId } from "./builder-editing";
import {
  OVERVIEW,
  sectionFromHash,
  sectionHash,
  type EditorSection,
} from "./editor-section";
import type { BlocksUpdate } from "./plan-block-list";
import type { SettingsPatch } from "./program-settings";
import { useAutosavedDraft, type BuilderDraft } from "./use-autosaved-draft";
import { useHydrated } from "./use-hydrated";

export type DraftView = Extract<ProgramDraftView, { state: "draft" }>;

/** What the builder shows and allows for one block of a plan under way. */
export type BlockPlace = {
  standing: BlockStanding;
  weeksFloor: number | null;
  refusesDeload: boolean;
};

export type PlanDating = {
  dayOne: CalendarDay;
  checkInWeekday: Weekday | null;
  today: CalendarDay;
};

export type StandingClient = Pick<DraftView["client"], "firstName" | "gender">;

/** A later draft's blocks read against the published plan she is following; a draft of version 1 has none. */
export type PlanStandings = {
  places: readonly BlockPlace[];
  firstFreePlace: number;
  dating: PlanDating;
  client: StandingClient;
};

export type BlockUnderWay = { place: BlockPlace; client: StandingClient };

function planDatingOf(
  published: PublishedPlanView,
  now: string,
  timeZone: string,
): PlanDating {
  return {
    dayOne: calendarDayOf(published.dayOne, timeZone),
    checkInWeekday: published.checkInWeekday,
    today: calendarDayOf(now, timeZone),
  };
}

/** The published plan she is following: `calendar` dates its weeks as published. */
export type DatedPlan = {
  plan: PlanUnderWay;
  dating: PlanDating;
  calendar: PlanCalendar;
};

// The publish request sends the same browser time zone, so the builder and
// the server judge the same day.

function usePlanUnderWay(view: DraftView, now: string): DatedPlan | null {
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
      dating.checkInWeekday,
    );

    return { plan, dating, calendar };
  }, [publishedPlan, now, timeZone]);
}

// A block that is not upcoming is the first draft block of its origin, the
// only one the plan's started-block answers are about.
function standingsOf(
  plan: PlanUnderWay,
  blocks: readonly Block[],
): Pick<PlanStandings, "places" | "firstFreePlace"> {
  return {
    firstFreePlace: plan.firstFreePlace(blocks),
    places: blocks.map((block, index) => {
      const standing = plan.standingOf(blocks, index);
      if (standing.status === "upcoming") {
        return { standing, weeksFloor: null, refusesDeload: false };
      }

      return {
        standing,
        weeksFloor: plan.weeksFloorOf(block),
        refusesDeload: plan.refusesDeloadFor(block),
      };
    }),
  };
}

export function hasEnded(
  standings: PlanStandings | undefined,
  index: number,
): boolean {
  return standings?.places[index]?.standing.status === "ended";
}

function defaultSection(
  plan: PlanUnderWay | null,
  blocks: readonly Block[],
): EditorSection {
  const current = plan?.currentBlockOf(blocks);

  return current ? { kind: "block", blockId: current.id } : OVERVIEW;
}

function blockSetupOf(view: DraftView, draft: BuilderDraft): BlockSetup {
  return { ...view.startingBlockSetup, language: draft.language };
}

export function useBuilderState(view: DraftView) {
  const { draft, change, saving } = useAutosavedDraft({
    clientId: view.client.clientId,
    content: view.content,
    level: view.level,
    language: view.language,
    updatedAt: view.updatedAt,
  });
  const location = useLocation();
  const hydrated = useHydrated();
  const [now] = useState(view.now);
  const planUnderWay = usePlanUnderWay(view, now);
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
  const opening = defaultSection(planUnderWay?.plan ?? null, blocks);
  // The server cannot see the address's hash, so hydration starts on the
  // section the builder opens on and follows the hash once hydrated.
  const selected =
    (hydrated && sectionFromHash(location.hash, blocks)) || opening;
  const { client } = view;
  const standings: PlanStandings | undefined = useMemo(
    () =>
      planUnderWay
        ? {
            ...standingsOf(planUnderWay.plan, blocks),
            dating: planUnderWay.dating,
            client,
          }
        : undefined,
    [planUnderWay, blocks, client],
  );

  function select(section: EditorSection) {
    navigate(
      { search: location.search, hash: sectionHash(section) },
      { replace: true },
    );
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

  function changeSettings(patch: SettingsPatch) {
    change((current) => ({ ...current, ...patch }));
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

  function applySuggestion() {
    const suggested = programSuggestions.initialContent({
      ...blockSetupOf(view, draft),
      level: draft.level,
    });
    updateBlocks(() => suggested.plan.blocks);
  }

  return {
    draft,
    libraryEquipment: view.libraryEquipment,
    libraryExercises: view.libraryExercises,
    saving,
    selected,
    standings,
    planUnderWay,
    select,
    updateBlocks,
    changeSettings,
    replaceBlock,
    addBlock,
    removeBlock,
    applySuggestion,
  };
}

export type BuilderState = ReturnType<typeof useBuilderState>;
