import { useEffect, useRef, useState, type CSSProperties } from "react";

import { useClientReducedMotionPreference } from "~/shared/design-system/motion";

import {
  BlockEditing,
  LibraryPicks,
  LibrarySelection,
  type Block,
  type CardioSession,
  type ClientLevel,
  type Equipment,
  type LibraryExercise,
  type LibraryPick,
  type LibraryTarget,
  type ListedPlan,
  type ProgramLanguage,
  type Session,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BlockHeader } from "./block-header";
import { newBuilderId } from "./builder-editing";
import {
  CollapsedCardioSessionCard,
  OpenCardioSessionCard,
} from "./cardio-session-card";
import { LibraryTargetContext } from "./library-target";
import { CollapsedSessionCard, OpenSessionCard } from "./session-card";
import { SESSION_NAME_LABEL } from "./session-card-parts";
import { SessionDragLayer, type LibraryDrops } from "./session-dnd";
import { useMeasuredHeight } from "./use-measured-height";
import { usePendingFocus } from "./use-pending-focus";
import { WeekDays } from "./week-days";

export function openSessionIdOf(
  block: Block,
  chosen: string | undefined,
): string | undefined {
  const ids = BlockEditing.listedPlans(block).map(planIdOf);

  return chosen !== undefined && ids.includes(chosen) ? chosen : ids[0];
}

function planIdOf(plan: ListedPlan): string {
  return plan.kind === "cardio" ? plan.cardio.id : plan.session.id;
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

type LibrarySource = {
  libraryExercises: readonly LibraryExercise[];
  libraryEquipment: readonly Equipment[];
};

/** A library exercise dropped on a cardio session or a segment is taken and placed by the library's pick rules, as a pick from the panel is. */
function libraryDropsFor(
  block: Block,
  { libraryExercises, libraryEquipment }: LibrarySource,
  onChange: (block: Block) => void,
): LibraryDrops {
  const picks = new LibraryPicks({
    newId: newBuilderId,
    libraryExercises,
    libraryEquipment,
  });

  return {
    accepts: (pick: LibraryPick) => {
      if (pick.target === null) {
        return picks.refusalFor(block, pick) === undefined;
      }
      const offer = LibrarySelection.offerFor(pick.target, {
        block,
        libraryExercises,
      });

      return (
        offer !== null && LibrarySelection.offerTakes(offer, pick.exercise)
      );
    },
    apply: (pick: LibraryPick) =>
      onChange(picks.blockWithLibraryPick(block, pick)),
  };
}

type BlockWorkspaceProps = {
  block: Block;
  blockIndex: number;
  blocks: Block[];
  language: ProgramLanguage;
  level: ClientLevel;
  libraryEquipment: readonly Equipment[];
  libraryExercises: readonly LibraryExercise[];
  libraryTarget: LibraryTarget | null;
  openSessionId: string | undefined;
  onChange: (block: Block) => void;
  onOpenLibrary: (target: LibraryTarget) => void;
  onOpenSession: (sessionId: string) => void;
  onRemove: () => void;
};

export function BlockWorkspace({
  block,
  blockIndex,
  blocks,
  language,
  level,
  libraryEquipment,
  libraryExercises,
  libraryTarget,
  openSessionId,
  onChange,
  onOpenLibrary,
  onOpenSession,
  onRemove,
}: BlockWorkspaceProps) {
  const header = useMeasuredHeight();
  const reducedMotion = useClientReducedMotionPreference();
  const articles = useRef(new Map<string, HTMLElement>());
  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const focusLater = usePendingFocus();
  const libraryDrops = libraryDropsFor(
    block,
    { libraryExercises, libraryEquipment },
    onChange,
  );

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
                  block={block}
                  key={session.id}
                  level={level}
                  libraryEquipment={libraryEquipment}
                  libraryExercises={libraryExercises}
                  onChange={(next) => onChange(blockWithSession(block, next))}
                  onOpenLibrary={onOpenLibrary}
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
