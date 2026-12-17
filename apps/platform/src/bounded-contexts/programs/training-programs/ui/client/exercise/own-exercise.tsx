import {
  ArrowLeftRight,
  ChevronRight,
  ListChecks,
  SearchX,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { Link, useLocation } from "react-router";

import { cn } from "~/shared/design-system/lib";
import {
  EmptyState,
  PortalBackLink,
  PortalPageHeader,
  PortalWidget,
} from "~/shared/design-system/portal";
import { buttonVariants } from "~/shared/design-system/primitives";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  CLIENT_PROGRAM_PATH,
  ownExercisePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { OwnExerciseView } from "~/bounded-contexts/programs/training-programs/public/program-document";

import { ExerciseVideo } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/exercise-detail";

function useArrivalFocus(heading: RefObject<HTMLHeadingElement | null>) {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [pathname, heading]);
}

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

function ExerciseNotFound({
  heading,
}: {
  heading: RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <div data-parity-root="ClientExercise">
      <PortalPageHeader title="Exercise" headingRef={heading} />
      <EmptyState
        icon={SearchX}
        title="We couldn't find this exercise"
        description="It may have changed since your program was shared. Your program always has the latest."
        action={
          <Link
            to={CLIENT_PROGRAM_PATH}
            className={buttonVariants({ size: "sm" })}
          >
            Go to your program
          </Link>
        }
      />
    </div>
  );
}

export function OwnExercise({ view }: { view: OwnExerciseView }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useArrivalFocus(heading);

  if (view.state === "not-found") {
    return <ExerciseNotFound heading={heading} />;
  }

  const { exercise, cues, swaps } = view;
  const hasVideo = exercise.videoPath !== null;

  return (
    <div data-parity-root="ClientExercise">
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
