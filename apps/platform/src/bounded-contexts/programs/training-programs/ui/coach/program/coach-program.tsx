import {
  formatDayMonth,
  useCalendarDayTimeZone,
  WIDGET_TITLE_CLASS,
} from "~/shared/design-system/lib";
import { EmptyState, SettingsSection } from "~/shared/design-system/portal";
import {
  Badge,
  buttonVariants,
  cardVariants,
} from "~/shared/design-system/primitives";
import { History, Pencil } from "lucide-react";
import { Link } from "react-router";

import { ClientPageHeader } from "~/bounded-contexts/clients/clients/ui/shared/client-page-header";
import { programBuilderPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import type {
  ProgramPageView,
  ProgramPlanView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";
import { possessivePronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";

import { ExerciseLibraryLink } from "./exercise-library-link";

import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { programReadingOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";
import {
  ProgramViewer,
  type UnwrittenBlock,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-viewer";
import { useUrlWeekSelection } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-selection";

type DraftPage = Extract<ProgramPageView, { state: "draft" }>;
type PublishedPage = Extract<ProgramPageView, { state: "published" }>;

function unwrittenDescription({ name, start }: UnwrittenBlock): string {
  return `${name} has no sessions. It must be published before it starts on ${longDayMonthText(start)}.`;
}

function unwrittenAfterCoachingEnded({ name }: UnwrittenBlock): string {
  return `${name} has no sessions.`;
}

function draftDescription({
  client,
  coachingEnded,
  versionNumber,
}: DraftPage): string {
  const promise = coachingEnded
    ? `${possessivePronoun(client.gender).capitalised} coaching has ended.`
    : `${client.firstName} sees her program once you publish it.`;

  return `Version ${versionNumber} is a draft. ${promise}`;
}

function NoPublishedVersion({ page }: { page: DraftPage }) {
  return (
    <div className={cardVariants({ variant: "panel" })}>
      <EmptyState
        action={
          <Link
            className={buttonVariants({ size: "sm", variant: "primary" })}
            to={programBuilderPath(page.client.clientId)}
          >
            Continue draft
          </Link>
        }
        description={draftDescription(page)}
        icon={Pencil}
        title="No published version yet"
      />
    </div>
  );
}

function ProgramVersions({
  plan,
  timeZone,
}: {
  plan: ProgramPlanView;
  timeZone: string;
}) {
  return (
    <SettingsSection
      data-parity-root="ProgramVersions"
      headingId="program-versions"
      icon={History}
      title="Versions"
    >
      <ol className="divide-y divide-border-subtle">
        <li
          className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 py-4 sm:px-6"
          data-parity="version"
        >
          <div className="grid min-w-0 gap-1">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span
                className={WIDGET_TITLE_CLASS}
              >{`Version ${plan.versionNumber}`}</span>
              <Badge tone="success">Published</Badge>
              <span className="text-text-secondary tabular-nums">
                {formatDayMonth(plan.publishedAt, timeZone)}
              </span>
            </p>
          </div>
        </li>
      </ol>
    </SettingsSection>
  );
}

function PublishedProgram({
  page,
  timeZone,
}: {
  page: PublishedPage;
  timeZone: string;
}) {
  const selection = useUrlWeekSelection();

  return (
    <ProgramViewer
      exerciseDetailFooter={(exercise) => (
        <ExerciseLibraryLink exercise={exercise} />
      )}
      planPlacement="before-week"
      planVoice="coach"
      reading={programReadingOf(page, timeZone)}
      selection={selection}
      unwrittenDescription={
        page.coachingEnded ? unwrittenAfterCoachingEnded : unwrittenDescription
      }
      versions={<ProgramVersions plan={page.plan} timeZone={timeZone} />}
    />
  );
}

export function CoachProgram({ view }: { view: ProgramPageView }) {
  const timeZone = useCalendarDayTimeZone();
  const { client } = view;
  const subtitle =
    view.state === "published"
      ? `Version ${view.plan.versionNumber} · published ${formatDayMonth(view.plan.publishedAt, timeZone)}`
      : undefined;

  return (
    <div className="w-full pb-12" data-parity-root="ClientProgramPage">
      <ClientPageHeader
        client={{
          clientId: client.clientId,
          name: `${client.firstName} ${client.lastName}`.trim(),
        }}
        subtitle={subtitle}
        title="Program"
      />
      {view.state === "published" ? (
        <PublishedProgram page={view} timeZone={timeZone} />
      ) : (
        <NoPublishedVersion page={view} />
      )}
    </div>
  );
}
