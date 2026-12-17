import { PortalPageHeader } from "~/shared/design-system/portal";
import { buttonVariants } from "~/shared/design-system/primitives";
import { Download } from "lucide-react";
import {
  Link,
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { CLIENT_PORTAL_PATH } from "~/bounded-contexts/access/public/paths";
import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import { ownProgramDocumentPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import { ClientProgram } from "~/bounded-contexts/programs/training-programs/ui/client/program/client-program";
import { subscriptionsContext } from "~/bounded-contexts/sales/public/request-context";
import { ProgramOnItsWay } from "~/bounded-contexts/sales/subscriptions/ui/client/status/program-on-its-way";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

export async function loader(args: LoaderFunctionArgs) {
  const program = await args.context
    .get(trainingProgramsContext)
    .ownProgramController.loadOwnProgram(args);
  if (program.state === "published") return { program, programStatus: null };

  const programStatus = await args.context
    .get(subscriptionsContext)
    .subscriptionController.loadProgramStatus(args);

  return { program, programStatus };
}

export const meta: MetaFunction = () => clientPortalPageMeta("Program | Evoa");

export default function ClientProgramRoute() {
  const { program, programStatus } = useLoaderData<typeof loader>();

  if (program.state === "published") {
    return (
      <div data-parity-root="ClientProgram">
        <PortalPageHeader
          actions={
            <Link
              className={buttonVariants({ size: "sm", variant: "ghost" })}
              to={ownProgramDocumentPath()}
            >
              <Download aria-hidden="true" />
              PDF
              <span className="sr-only">{`: download version ${program.plan.versionNumber}`}</span>
            </Link>
          }
          actionsPlacement="beside-title"
          title="Program"
        />
        <div className="grid grid-cols-1 gap-6">
          <ClientProgram view={program} />
        </div>
      </div>
    );
  }

  return (
    <div data-parity-root="ClientProgram">
      <PortalPageHeader title="Program" />
      <ProgramOnItsWay
        dashboardHref={CLIENT_PORTAL_PATH}
        status={programStatus}
      />
    </div>
  );
}
