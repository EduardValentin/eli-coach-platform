import { PortalPageHeader } from "~/shared/design-system/portal";
import { buttonVariants } from "~/shared/design-system/primitives";
import { Download } from "lucide-react";
import { useRef } from "react";
import {
  Link,
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
  type ShouldRevalidateFunction,
} from "react-router";

import { CLIENT_PORTAL_PATH } from "~/bounded-contexts/access/public/paths";
import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import {
  isOwnWhatChangedDismissalPath,
  ownProgramDocumentPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { ClientProgram } from "~/bounded-contexts/programs/training-programs/ui/client/program/client-program";
import { WhatChangedNotice } from "~/bounded-contexts/programs/training-programs/ui/client/program/what-changed-notice";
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

export const shouldRevalidate: ShouldRevalidateFunction = ({
  defaultShouldRevalidate,
  formAction,
}) =>
  isOwnWhatChangedDismissalPath(formAction) ? false : defaultShouldRevalidate;

export const meta: MetaFunction = () => clientPortalPageMeta("Program | Evoa");

export default function ClientProgramRoute() {
  const { program, programStatus } = useLoaderData<typeof loader>();
  const heading = useRef<HTMLHeadingElement>(null);

  if (program.state === "published") {
    return (
      <div>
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
          headingRef={heading}
          title="Program"
        />
        <div className="grid grid-cols-1 gap-6">
          <WhatChangedNotice
            onDismissed={() => heading.current?.focus()}
            whatChanged={program.whatChanged}
          />
          <ClientProgram view={program} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PortalPageHeader title="Program" />
      <ProgramOnItsWay
        dashboardHref={CLIENT_PORTAL_PATH}
        status={programStatus}
      />
    </div>
  );
}
