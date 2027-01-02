import {
  ArrowLeftRight,
  ChevronRight,
  ListChecks,
  type LucideIcon,
} from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { Link } from "react-router";

import { cn } from "~/shared/design-system/lib";
import {
  PortalBackLink,
  PortalPageHeader,
  PortalWidget,
} from "~/shared/design-system/portal";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  CLIENT_PROGRAM_PATH,
  ownExercisePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { OwnExerciseView } from "~/bounded-contexts/programs/training-programs/public/program-document";

import { useArrivalFocus } from "~/bounded-contexts/programs/training-programs/ui/client/arrival-focus";
import { ProgramItemNotFound } from "~/bounded-contexts/programs/training-programs/ui/client/program-item-not-found";
import { ExerciseVideo } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/exercise-detail";

function GuideSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  const headingId = useId();

  return (
    <PortalWidget title={title} icon={icon} headingId={headingId}>
      {children}
    </PortalWidget>
  );
}

function SwapLink({ swap }: { swap: LibraryExercise }) {
  return (
    <li>
      <Link
        to={ownExercisePath(swap.id)}
        className="group flex min-h-12 items-center justify-between gap-3 py-3 text-text-primary transition-colors hover:text-primary"
      >
        <span className="grid gap-0.5">
          <span className="text-sm font-medium">{swap.name}</span>
          {swap.equipment.length > 0 && (
            <span className="text-xs text-text-secondary">
              {swap.equipment.join(", ")}
            </span>
          )}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-text-secondary group-hover:text-primary"
        />
      </Link>
    </li>
  );
}

export function OwnExercise({ view }: { view: OwnExerciseView }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useArrivalFocus(heading);

  if (view.state === "not-found") {
    return (
      <ProgramItemNotFound
        pageTitle="Exercise"
        message="We couldn't find this exercise"
        heading={heading}
      />
    );
  }

  const { exercise, cues, swaps } = view;
  const hasVideo = exercise.videoPath !== null;

  return (
    <div>
      <PortalBackLink to={CLIENT_PROGRAM_PATH}>Back to program</PortalBackLink>
      <PortalPageHeader
        eyebrow="Exercise"
        title={exercise.name}
        subtitle={
          exercise.primaryMuscles.length > 0
            ? exercise.primaryMuscles.join(" · ")
            : undefined
        }
        headingRef={heading}
      />
      <div
        className={cn("grid items-start gap-6", {
          "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]": hasVideo,
          "max-w-reading": !hasVideo,
        })}
      >
        <ExerciseVideo key={exercise.id} exercise={exercise} />
        <div className="grid gap-6">
          {cues.length > 0 && (
            <GuideSection title="How to do it" icon={ListChecks}>
              <div className="grid gap-3 text-sm leading-relaxed whitespace-pre-line text-text-primary">
                {cues.map((cue) => (
                  <p key={cue}>{cue}</p>
                ))}
              </div>
            </GuideSection>
          )}
          {swaps.length > 0 && (
            <GuideSection title="Swaps" icon={ArrowLeftRight}>
              <div className="grid gap-3">
                <p className="text-sm text-text-secondary">
                  If you can't do this one today, do one of these instead.
                </p>
                <ul className="divide-y divide-border-subtle">
                  {swaps.map((swap) => (
                    <SwapLink key={swap.id} swap={swap} />
                  ))}
                </ul>
              </div>
            </GuideSection>
          )}
        </div>
      </div>
    </div>
  );
}
