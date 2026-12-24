import { PORTAL_PAGE_TITLE_CLASS } from "~/shared/design-system/lib";
import { PortalBackLink } from "~/shared/design-system/portal";
import { Avatar, buttonVariants } from "~/shared/design-system/primitives";
import { FolderOpen } from "lucide-react";
import { useState } from "react";
import {
  isRouteErrorResponse,
  Link,
  useLoaderData,
  useRouteError,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import {
  checkInsContext,
  clientOnboardingContext,
  clientProfileContext,
  clientsContext,
} from "~/bounded-contexts/clients/public/request-context";
import { ScheduleCheckInAction } from "~/bounded-contexts/clients/check-ins/ui/coach/schedule/schedule-check-in-action";
import { WeeklyCheckInPanel } from "~/bounded-contexts/clients/check-ins/ui/coach/series/weekly-check-in-panel";
import { OnboardingPanel } from "~/bounded-contexts/clients/client-profile/ui/coach/onboarding/onboarding-panel";
import { MEASUREMENTS_COPY } from "~/bounded-contexts/clients/client-profile/public/measurements";
import { ClientProfileBlock } from "~/bounded-contexts/clients/client-profile/ui/coach/profile/client-profile-block";
import { MeasurementsTable } from "~/bounded-contexts/clients/client-profile/ui/shared/measurements/measurements-table";
import { clientAvatarSrc } from "~/bounded-contexts/clients/client-profile/ui/shared/avatar/client-avatar-src";
import { PhotoViewDialog } from "~/bounded-contexts/clients/client-profile/ui/shared/photos/photo-view-dialog";
import { coachClientResourcesPath } from "~/bounded-contexts/clients/client-resources/public/paths";
import { clientFullName } from "~/bounded-contexts/clients/clients/public/clients";
import { COACH_CLIENTS_PATH } from "~/bounded-contexts/clients/clients/public/paths";
import { AssessmentCallBlock } from "~/bounded-contexts/clients/clients/ui/coach/clients/assessment-call-block";
import { ClientStatusBadge } from "~/bounded-contexts/clients/clients/ui/coach/clients/client-status-badge";
import { InvitationBlock } from "~/bounded-contexts/clients/clients/ui/coach/clients/invitation-block";
import { NeedsRefundBadge } from "~/bounded-contexts/clients/clients/ui/shared/needs-refund-badge";
import { CheckInFormsSection } from "~/bounded-contexts/programs/check-in-forms/ui/coach/check-in-forms-section";
import {
  checkInFormsContext,
  trainingProgramsContext,
} from "~/bounded-contexts/programs/public/request-context";
import { ProgramCard } from "~/bounded-contexts/programs/training-programs/ui/coach/program/program-card";
import { subscriptionsContext } from "~/bounded-contexts/sales/public/request-context";
import { SubscriptionSummary } from "~/bounded-contexts/sales/subscriptions/ui/coach/clients/subscription-summary";
import { ClientNotFound } from "~/surfaces/coach-portal/sections/client-not-found";

const CLIENT_NOT_FOUND_STATUS = 404;

export async function loader(args: LoaderFunctionArgs) {
  const { clientId } = args.params;

  if (!clientId) {
    throw new Response("Not Found", { status: CLIENT_NOT_FOUND_STATUS });
  }

  const { clientProfileController } = args.context.get(clientProfileContext);
  const { coachCheckInsController, coachCheckInSeriesController } =
    args.context.get(checkInsContext);
  const [
    client,
    subscription,
    review,
    profile,
    measurements,
    scheduling,
    weekly,
    program,
    checkInForms,
  ] = await Promise.all([
    args.context
      .get(clientsContext)
      .coachClientsController.loadClient(args, clientId),
    args.context
      .get(subscriptionsContext)
      .coachSalesController.loadClientSubscription(args, clientId),
    args.context
      .get(clientOnboardingContext)
      .onboardingReviewController.loadReview(args, clientId),
    clientProfileController.load(args, clientId),
    clientProfileController.loadMeasurements(args, clientId),
    coachCheckInsController.loadClientScheduling(args, clientId),
    coachCheckInSeriesController.loadClientSeries(args, clientId),
    args.context
      .get(trainingProgramsContext)
      .coachProgramController.loadCard(args, clientId),
    args.context
      .get(checkInFormsContext)
      .coachCheckInFormsController.loadClientCheckInForms(args, clientId),
  ]);

  return {
    client,
    subscription,
    review,
    profile,
    measurements,
    scheduling,
    weekly,
    program,
    checkInForms,
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  {
    title: loaderData
      ? `${clientFullName(loaderData.client)} | Evoa`
      : "Clients | Evoa",
  },
];

export function ErrorBoundary() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === CLIENT_NOT_FOUND_STATUS) {
    return <ClientNotFound />;
  }

  throw error;
}

export default function CoachClientRoute() {
  const {
    client,
    subscription,
    review,
    profile,
    measurements,
    scheduling,
    weekly,
    program,
    checkInForms,
  } = useLoaderData<typeof loader>();
  const name = clientFullName(client);
  const [viewingEntryId, setViewingEntryId] = useState<string | null>(null);
  const viewedEntry = measurements.find((entry) => entry.id === viewingEntryId);
  const answersApproved = review.submitted?.stage === "approved";
  const onboarding = (
    <OnboardingPanel
      client={client}
      review={review}
      statusBadge={<ClientStatusBadge status={client.status} />}
    />
  );

  return (
    <div className="w-full pb-12">
      <PortalBackLink to={COACH_CLIENTS_PATH}>Back to Clients</PortalBackLink>

      <header className="mb-10 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-5">
          <Avatar
            imageUrl={clientAvatarSrc(profile.avatarUrl)}
            name={name}
            size="lg"
          />
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <h1 className={PORTAL_PAGE_TITLE_CLASS}>{name}</h1>
              {client.needsRefund && <NeedsRefundBadge />}
            </div>
            <p className="text-text-secondary">{client.email}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 md:shrink-0">
          <Link
            className={buttonVariants({ size: "md", variant: "outline" })}
            to={coachClientResourcesPath(client.clientId)}
          >
            <FolderOpen aria-hidden="true" size={16} />
            Resources
          </Link>
          <ScheduleCheckInAction client={client} scheduling={scheduling} />
        </div>
      </header>

      <ClientProfileBlock clientId={client.clientId} profile={profile} />
      {client.invitation && (
        <InvitationBlock client={client} invitation={client.invitation} />
      )}
      {!answersApproved && onboarding}
      <ProgramCard card={program} clientId={client.clientId} />
      <CheckInFormsSection client={client} view={checkInForms} />
      {subscription && (
        <>
          <SubscriptionSummary
            className="mb-8"
            gender={client.gender}
            subscription={subscription}
          />
          <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
            <WeeklyCheckInPanel
              client={client}
              scheduling={scheduling}
              suggestedWeekday={profile.preferences.preferredCheckInWeekday}
              weekly={weekly}
            />
          </div>
        </>
      )}
      <MeasurementsTable
        className="mb-8"
        emptyMessage={MEASUREMENTS_COPY.empty(client.gender)}
        headingId="measurements-panel-heading"
        heightCm={profile.coaching?.heightCm ?? null}
        measurements={measurements}
        onViewPhotos={(entry) => setViewingEntryId(entry.id)}
        perspective="coach"
        ratioHidden={review.submitted?.pregnancyContext ?? false}
      >
        <PhotoViewDialog
          onClose={() => setViewingEntryId(null)}
          entry={viewedEntry}
          viewer={{ role: "coach", clientFirstName: client.firstName }}
        />
      </MeasurementsTable>
      {answersApproved && onboarding}
      <AssessmentCallBlock client={client} />
    </div>
  );
}
