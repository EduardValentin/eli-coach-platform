import { PortalPageHeader } from "~/shared/design-system/portal";
import {
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { CLIENT_PORTAL_PATH } from "~/bounded-contexts/access/public/paths";
import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import { ClientProgram } from "~/bounded-contexts/programs/training-programs/ui/client/program/client-program";
import { subscriptionsContext } from "~/bounded-contexts/sales/public/request-context";
import { ProgramOnItsWay } from "~/bounded-contexts/sales/subscriptions/ui/client/status/program-on-its-way";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

export async function loader(args: LoaderFunctionArgs) {
  const [program, programStatus] = await Promise.all([
    args.context
      .get(trainingProgramsContext)
      .ownProgramController.loadOwnProgram(args),
    args.context
      .get(subscriptionsContext)
      .subscriptionController.loadProgramStatus(args),
  ]);

  return { program, programStatus };
}

export const meta: MetaFunction = () => clientPortalPageMeta("Program | Evoa");

export default function ClientProgramRoute() {
  const { program, programStatus } = useLoaderData<typeof loader>();

  return (
    <div data-parity-root="ClientProgram">
      <PortalPageHeader title="Program" />
      {program.state === "published" ? (
        <div className="grid grid-cols-1 gap-6">
          <ClientProgram view={program} />
        </div>
      ) : (
        <ProgramOnItsWay
          dashboardHref={CLIENT_PORTAL_PATH}
          status={programStatus}
        />
      )}
    </div>
  );
}
