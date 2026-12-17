import {
  formatDayMonth,
  useCalendarDayTimeZone,
} from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import {
  buttonVariants,
  cardVariants,
} from "~/shared/design-system/primitives";
import { FileText, Pencil } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { Link } from "react-router";

import { ClientPageHeader } from "~/bounded-contexts/clients/clients/ui/shared/client-page-header";
import {
  programBuilderPath,
  programDocumentPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramPageView } from "~/bounded-contexts/programs/training-programs/public/program-page";
import { possessivePronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";

import { libraryLinkFooter } from "./exercise-library-link";
import {
  NextVersionAction,
  type NextVersionPlacement,
} from "./next-version-action";
import { NoProgramState } from "./no-program-state";
import { UpcomingBlockWarnings } from "./upcoming-block-warnings";

import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { programReadingOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";
import {
  ProgramVersions,
  type ListedVersion,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-versions";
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
          <NextVersionAction
            clientId={page.client.clientId}
            offer="continue-draft"
            placement="week-panel"
          />
        }
        description={draftDescription(page)}
        icon={Pencil}
        title="No published version yet"
      />
    </div>
  );
}

type NextVersionOf = (placement: NextVersionPlacement) => ReactNode;

function PublishedProgram({
  page,
  timeZone,
  nextVersion,
}: {
  page: PublishedPage;
  timeZone: string;
  nextVersion: NextVersionOf;
}) {
  const selection = useUrlWeekSelection();
  const versionAction = (version: ListedVersion) =>
    version.status === "draft" ? (
      <Link
        className={buttonVariants({ size: "sm", variant: "outline" })}
        to={programBuilderPath(page.client.clientId)}
      >
        <Pencil aria-hidden="true" />
        Continue draft
      </Link>
    ) : (
      <Link
        className={buttonVariants({ size: "sm", variant: "outline" })}
        to={programDocumentPath(page.client.clientId, version.number)}
      >
        <FileText aria-hidden="true" />
        Open document
        <span className="sr-only">{`, version ${version.number}`}</span>
      </Link>
    );

  return (
    <ProgramViewer
      archivedMark="shown"
      exerciseDetailFooter={libraryLinkFooter}
      planNotice={
        !page.coachingEnded && (
          <UpcomingBlockWarnings plan={page.plan} timeZone={timeZone} />
        )
      }
      planPlacement="before-week"
      planVoice="coach"
      reading={programReadingOf(page, timeZone)}
      selection={selection}
      unwrittenAction={nextVersion("week-panel")}
      unwrittenDescription={
        page.coachingEnded ? unwrittenAfterCoachingEnded : unwrittenDescription
      }
      versions={
        <ProgramVersions
          action={versionAction}
          publishedNumber={page.plan.versionNumber}
          states="shown"
          versions={page.versions}
        />
      }
    />
  );
}

export function CoachProgram({ view }: { view: ProgramPageView }) {
  const timeZone = useCalendarDayTimeZone();
  const heading = useRef<HTMLHeadingElement>(null);
  const { client } = view;

  if (view.state === "no-program") {
    return (
      <div className="w-full pb-12">
        <ClientPageHeader client={clientLinkOf(view)} title="Program" />
        <div className={cardVariants({ variant: "panel" })}>
          <NoProgramState
            standing={view.standing}
            gender={client.gender}
            clientId={client.clientId}
          />
        </div>
      </div>
    );
  }

  if (view.state === "draft") {
    return (
      <div className="w-full pb-12">
        <ClientPageHeader client={clientLinkOf(view)} title="Program" />
        <NoPublishedVersion page={view} />
      </div>
    );
  }

  const nextVersion: NextVersionOf = (placement) =>
    view.nextVersion === "none" ? null : (
      <NextVersionAction
        clientId={client.clientId}
        offer={view.nextVersion}
        onRefused={() => heading.current?.focus()}
        placement={placement}
      />
    );

  return (
    <div className="w-full pb-12">
      <ClientPageHeader
        actions={
          <>
            <Link
              className={buttonVariants({ size: "md", variant: "outline" })}
              to={programDocumentPath(client.clientId, view.plan.versionNumber)}
            >
              <FileText aria-hidden="true" />
              Open document
            </Link>
            {nextVersion("page-header")}
          </>
        }
        client={clientLinkOf(view)}
        headingRef={heading}
        subtitle={`Version ${view.plan.versionNumber} · published ${formatDayMonth(view.plan.publishedAt, timeZone)}`}
        title="Program"
      />
      <PublishedProgram
        nextVersion={nextVersion}
        page={view}
        timeZone={timeZone}
      />
    </div>
  );
}

function clientLinkOf({ client }: ProgramPageView) {
  return {
    clientId: client.clientId,
    name: `${client.firstName} ${client.lastName}`.trim(),
  };
}
