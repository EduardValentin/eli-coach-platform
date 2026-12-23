import { PortalPageHeader } from "~/shared/design-system/portal";
import {
  useLoaderData,
  useOutletContext,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import {
  clientOnboardingContext,
  clientProfileContext,
} from "~/bounded-contexts/clients/public/request-context";
import { MeasurementsNudge } from "~/bounded-contexts/clients/client-profile/ui/client/nudge/measurements-nudge";
import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { CheckInFormDueLine } from "~/bounded-contexts/programs/check-in-forms/ui/client/check-in-form-due-line";
import {
  checkInFormsContext,
  trainingProgramsContext,
} from "~/bounded-contexts/programs/public/request-context";
import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";
import { subscriptionsContext } from "~/bounded-contexts/sales/public/request-context";
import { ProgramReadyCard } from "~/bounded-contexts/sales/subscriptions/ui/client/status/program-ready-card";
import { ProgramStatusCard } from "~/bounded-contexts/sales/subscriptions/ui/client/status/program-status-card";
import type { ClientShellPresentation } from "~/surfaces/client-portal/shell/client-identity-presentation";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

export async function loader(args: LoaderFunctionArgs) {
  const [
    programStatus,
    detailsRequest,
    { dueLine },
    programState,
    checkInForm,
  ] = await Promise.all([
    args.context
      .get(subscriptionsContext)
      .subscriptionController.loadProgramStatus(args),
    args.context
      .get(clientOnboardingContext)
      .clientOnboardingController.loadOpenRequest(args),
    args.context
      .get(clientProfileContext)
      .clientMeasurementsController.loadNudge(args),
    args.context
      .get(trainingProgramsContext)
      .ownProgramController.loadOwnProgramState(args),
    args.context
      .get(checkInFormsContext)
      .ownCheckInFormController.loadOwnCheckInForm(args),
  ]);

  return { checkInForm, detailsRequest, dueLine, programState, programStatus };
}

export const meta: MetaFunction = () =>
  clientPortalPageMeta("Dashboard | Evoa");

export default function ClientHomeRoute() {
  const { greeting } = useOutletContext<ClientShellPresentation>();
  const { checkInForm, detailsRequest, dueLine, programState, programStatus } =
    useLoaderData<typeof loader>();

  return (
    <div className="w-full">
      <div>
        <PortalPageHeader
          subtitle={<span>Here is your daily snapshot and current focus.</span>}
          title={<span>{greeting}</span>}
        />
      </div>
      {programState === "published" ? (
        <ProgramReadyCard programHref={CLIENT_PROGRAM_PATH} />
      ) : (
        programStatus && (
          <ProgramStatusCard
            detailsRequest={detailsRequest}
            status={programStatus}
          />
        )
      )}
      <CheckInFormDueLine href={CLIENT_CHECK_IN_FORM_PATH} view={checkInForm} />
      <MeasurementsNudge dueLine={dueLine} />
    </div>
  );
}
