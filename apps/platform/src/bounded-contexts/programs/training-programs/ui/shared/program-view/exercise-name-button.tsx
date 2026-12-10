import { CirclePlay } from "lucide-react";
import { useId, type ReactNode } from "react";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";
import { Badge, linkVariants } from "~/shared/design-system/primitives";

import {
  useOpenExerciseDetail,
  type ExerciseDetailContent,
} from "./exercise-detail-content";
import { useShowsArchivedMark } from "./archived-mark";
import { InlineTextButton } from "./inline-text-button";
import { exerciseNameOf } from "./program-view";

type NameWeight = "semibold" | "medium";

type NameSize = "base" | "compact" | "in-table";

const ROW_CLASS: Record<NameSize, string> = {
  base: "min-h-12",
  compact: "min-h-10",
  "in-table": "",
};
const TEXT_SIZE: Record<NameSize, "base" | "sm"> = {
  base: "base",
  compact: "sm",
  "in-table": "base",
};
const PLAIN_TEXT_CLASS: Record<NameSize, string> = {
  base: "text-base",
  compact: "text-sm",
  "in-table": "text-base",
};
const PLAIN_WEIGHT_CLASS: Record<NameWeight, string> = {
  semibold: "font-semibold",
  medium: "font-medium",
};

function ExerciseNameWords({ exercise }: { exercise: LibraryExercise }) {
  const words = exercise.name.split(" ");
  const lastWord = words.pop();

  return (
    <>
      {words.length > 0 && `${words.join(" ")} `}
      <span className="whitespace-nowrap">
        {lastWord}
        {exercise.videoPath && (
          <CirclePlay
            aria-hidden="true"
            className="ml-2 inline size-[1em] align-[-0.15em] text-primary"
          />
        )}
      </span>
    </>
  );
}

export function ExerciseNameMark({ exercise }: { exercise: LibraryExercise }) {
  return (
    <span className={cn(linkVariants({ variant: "underlined" }), "min-w-0")}>
      <ExerciseNameWords exercise={exercise} />
    </span>
  );
}

export function ArchivedBadge({ id }: { id?: string }) {
  return (
    <Badge id={id} tone="muted">
      archived
    </Badge>
  );
}

/** Whether it is archived, what the name opens, then where it sits when the day holds it more than once: "archived, cues, segment 2". */
type SpokenOpens = {
  mark: "archived" | null;
  exercise: LibraryExercise;
  place: string | undefined;
};

function spokenOpens({ mark, exercise, place }: SpokenOpens): string {
  return [mark, exercise.videoPath ? "cues and video" : "cues", place]
    .filter(Boolean)
    .join(", ");
}

function ArchivedName({
  exercise,
  children,
}: {
  exercise: LibraryExercise;
  children: ReactNode;
}) {
  if (!useShowsArchivedMark(exercise)) return children;

  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2">
      {children}
      <ArchivedBadge />
    </span>
  );
}

type ExerciseNameButtonProps = {
  exercise: LibraryExercise | undefined;
  detail: ExerciseDetailContent | null;
  weight?: NameWeight;
  size?: NameSize;
  place?: string;
};

export function ExerciseNameButton({
  exercise,
  detail,
  weight = "semibold",
  size = "base",
  place,
}: ExerciseNameButtonProps) {
  const openDetail = useOpenExerciseDetail();
  const opensId = useId();
  const marked = useShowsArchivedMark(detail?.exercise);

  if (!detail) {
    return (
      <span
        className={cn(
          "inline-flex flex-wrap items-center gap-2 leading-snug text-text-primary",
          ROW_CLASS[size],
          PLAIN_TEXT_CLASS[size],
          PLAIN_WEIGHT_CLASS[weight],
        )}
      >
        {exerciseNameOf(exercise)}
      </span>
    );
  }

  return (
    <>
      <ArchivedName exercise={detail.exercise}>
        <InlineTextButton
          aria-haspopup="dialog"
          aria-describedby={opensId}
          size={TEXT_SIZE[size]}
          weight={weight}
          className={cn("leading-snug", ROW_CLASS[size])}
          onClick={(event) => openDetail(detail, event.currentTarget)}
        >
          <ExerciseNameWords exercise={detail.exercise} />
        </InlineTextButton>
      </ArchivedName>
      <span id={opensId} aria-hidden="true" className="sr-only">
        {spokenOpens({
          mark: marked ? "archived" : null,
          exercise: detail.exercise,
          place,
        })}
      </span>
    </>
  );
}
