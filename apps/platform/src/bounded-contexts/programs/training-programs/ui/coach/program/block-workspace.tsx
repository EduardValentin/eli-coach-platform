import { useEffect, useRef, useState, type CSSProperties } from "react";

import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import { useClientReducedMotionPreference } from "~/shared/design-system/motion";

import {
  BlockCalendar,
  BlockEditing,
  type LibraryPicks,
  type Block,
  type CardioSession,
  type ClientLevel,
  type Equipment,
  type LibraryExercise,
  type LibraryPick,
  type LibraryTarget,
  type ProgramLanguage,
  type Session,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { calendarDayOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { blockSpan } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";

import { BlockHeader } from "./block-header";
import type { BlockSchedule } from "./block-schedule";
import {
  CollapsedCardioSessionCard,
  OpenCardioSessionCard,
} from "./cardio-session-card";
import { LibraryTargetContext } from "./library-target";
import { CollapsedSessionCard, OpenSessionCard } from "./session-card";
import { SESSION_NAME_LABEL } from "./session-card-parts";
import { SessionDragLayer, type LibraryDrops } from "./session-dnd";
import { useMeasuredHeight } from "./use-measured-height";
import type { BlockUnderWay } from "./plan-standings";
import { usePendingFocus } from "./use-pending-focus";
import { WeekDays } from "./week-days";

export function openSessionIdOf(
  block: Block,
  chosen: string | undefined,
): string | undefined {
  const ids = BlockEditing.listedPlans(block).map(BlockCalendar.idOf);

  return chosen !== undefined && ids.includes(chosen) ? chosen : ids[0];
}

function blockWithSession(block: Block, session: Session): Block {
  return {
    ...block,
    sessions: block.sessions.map((other) =>
      other.id === session.id ? session : other,
    ),
  };
}

function blockWithCardio(block: Block, cardio: CardioSession): Block {
  return {
    ...block,
    cardioSessions: block.cardioSessions.map((other) =>
      other.id === cardio.id ? cardio : other,
    ),
  };
}

/** A library exercise dropped on a cardio session or a segment is taken and placed by the library's pick rules, as a pick from the panel is. */
function libraryDropsFor(
  block: Block,
  picks: LibraryPicks,
  onChange: (block: Block) => void,
): LibraryDrops {
  return {
    accepts: (pick: LibraryPick) => picks.refusalFor(block, pick) === undefined,
    apply: (pick: LibraryPick) =>
      onChange(picks.blockWithLibraryPick(block, pick)),
  };
}

type BlockWorkspaceProps = {
  block: Block;
  blockIndex: number;
  blocks: Block[];
  dayOne: string | null;
  language: ProgramLanguage;
  level: ClientLevel;
  libraryEquipment: readonly Equipment[];
  libraryExercises: readonly LibraryExercise[];
  libraryPicks: LibraryPicks;
  libraryTarget: LibraryTarget | null;
  openSessionId: string | undefined;
  onChange: (block: Block) => void;
  onOpenLibrary: (target: LibraryTarget) => void;
  onOpenSession: (sessionId: string) => void;
  onRemove: () => void;
  underWay?: BlockUnderWay;
};

export function BlockWorkspace({
  block,
  blockIndex,
  blocks,
  dayOne,
  language,
  level,
  libraryEquipment,
  libraryExercises,
  libraryPicks,
  libraryTarget,
  openSessionId,
  onChange,
  onOpenLibrary,
  onOpenSession,
  onRemove,
  underWay,
}: BlockWorkspaceProps) {
  const timeZone = useCalendarDayTimeZone();
  const { startWeek } = blockSpan(blocks, blockIndex);
  const schedule: BlockSchedule = {
    block,
    level,
    firstPlanWeek: startWeek,
    firstDay: dayOne
      ? calendarDayOf(dayOne, timeZone).addDays((startWeek - 1) * 7)
      : null,
  };
  const header = useMeasuredHeight();
  const reducedMotion = useClientReducedMotionPreference();
  const articles = useRef(new Map<string, HTMLElement>());
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const focusLater = usePendingFocus();
  const libraryDrops = libraryDropsFor(block, libraryPicks, onChange);

  useEffect(() => {
    if (!scrollTarget) return;
    articles.current.get(scrollTarget)?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
    setScrollTarget(null);
  }, [scrollTarget, reducedMotion]);

  function openFromWeek(sessionId: string) {
    onOpenSession(sessionId);
    setScrollTarget(sessionId);
  }

  function expandFromCard(sessionId: string) {
    focusLater(() =>
      articles.current
        .get(sessionId)
        ?.querySelector<HTMLElement>(`[aria-label="${SESSION_NAME_LABEL}"]`),
    );
    onOpenSession(sessionId);
  }

  function articleRefFor(sessionId: string) {
    return (element: HTMLElement | null) => {
      if (element) articles.current.set(sessionId, element);
      else articles.current.delete(sessionId);
    };
  }

  return (
    <section
      className="grid grid-cols-[minmax(0,1fr)] gap-6"
      data-parity-root="BlockWorkspace"
      style={{ "--block-header-height": `${header.height}px` } as CSSProperties}
    >
      <BlockHeader
        blocks={blocks}
        index={blockIndex}
        key={block.id}
        language={language}
        level={level}
        libraryExercises={libraryExercises}
        measureRef={header.measureRef}
        onChange={onChange}
        onRemove={onRemove}
        underWay={underWay}
      />
      <WeekDays
        block={block}
        level={level}
        libraryExercises={libraryExercises}
        onChange={onChange}
        onOpenSession={openFromWeek}
      />
      <LibraryTargetContext.Provider value={libraryTarget}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {BlockEditing.listedPlans(block).map((plan) => {
            if (plan.kind === "session") {
              const { session } = plan;

              return session.id === openSessionId ? (
                <OpenSessionCard
                  articleRef={articleRefFor(session.id)}
                  key={session.id}
                  libraryEquipment={libraryEquipment}
                  libraryExercises={libraryExercises}
                  onChange={(next) => onChange(blockWithSession(block, next))}
                  onOpenLibrary={onOpenLibrary}
                  schedule={schedule}
                  session={session}
                />
              ) : (
                <CollapsedSessionCard
                  articleRef={articleRefFor(session.id)}
                  block={block}
                  key={session.id}
                  level={level}
                  libraryExercises={libraryExercises}
                  onExpand={() => expandFromCard(session.id)}
                  session={session}
                />
              );
            }
            const { cardio } = plan;

            return cardio.id === openSessionId ? (
              <OpenCardioSessionCard
                articleRef={articleRefFor(cardio.id)}
                cardio={cardio}
                key={cardio.id}
                libraryDrops={libraryDrops}
                libraryExercises={libraryExercises}
                onChange={(next) => onChange(blockWithCardio(block, next))}
                onOpenLibrary={onOpenLibrary}
              />
            ) : (
              <CollapsedCardioSessionCard
                articleRef={articleRefFor(cardio.id)}
                cardio={cardio}
                key={cardio.id}
                onExpand={() => expandFromCard(cardio.id)}
              />
            );
          })}
        </div>
      </LibraryTargetContext.Provider>
      <SessionDragLayer />
    </section>
  );
}
