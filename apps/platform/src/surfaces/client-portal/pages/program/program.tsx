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
import type { OwnCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import { CheckInFormEntry } from "~/bounded-contexts/programs/check-in-forms/ui/client/check-in-form-entry";
import {
  CLIENT_CHECK_IN_FORM_PATH,
  CLIENT_SENT_CHECK_IN_FORMS_PATH,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { SentCheckInFormsLink } from "~/bounded-contexts/programs/check-in-forms/ui/client/sent-forms/sent-check-in-forms-link";
import {
  checkInFormsContext,
  trainingProgramsContext,
} from "~/bounded-contexts/programs/public/request-context";
import {
  isOwnWhatChangedDismissalPath,
  ownProgramDocumentPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { ClientProgram } from "~/bounded-contexts/programs/training-programs/ui/client/program/client-program";
import { WhatChangedNotice } from "~/bounded-contexts/programs/training-programs/ui/client/program/what-changed-notice";
import { subscriptionsContext } from "~/bounded-contexts/sales/public/request-context";
import { ProgramOnItsWay } from "~/bounded-contexts/sales/subscriptions/ui/client/status/program-on-its-way";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

const NO_CHECK_IN_FORM: OwnCheckInFormView = { state: "no-form" };

export async function loader(args: LoaderFunctionArgs) {
  const program = await args.context
    .get(trainingProgramsContext)
    .ownProgramController.loadOwnProgram(args);
  if (program.state === "published") {
    const checkInForm = await args.context
      .get(checkInFormsContext)
      .ownCheckInFormController.loadOwnCheckInForm(args);

    return { program, programStatus: null, checkInForm };
  }

  const programStatus = await args.context
    .get(subscriptionsContext)
    .subscriptionController.loadProgramStatus(args);

  return { program, programStatus, checkInForm: NO_CHECK_IN_FORM };
}

export const shouldRevalidate: ShouldRevalidateFunction = ({
  defaultShouldRevalidate,
  formAction,
}) =>
  isOwnWhatChangedDismissalPath(formAction) ? false : defaultShouldRevalidate;

export const meta: MetaFunction = () => clientPortalPageMeta("Program | Evoa");

export default function ClientProgramRoute() {
  const { program, programStatus, checkInForm } =
    useLoaderData<typeof loader>();
  const heading = useRef<HTMLHeadingElement>(null);

  if (program.state === "published") {
    return (
      <div>
        <PortalPageHeader
          actions={
            <>
              <CheckInFormEntry
                href={CLIENT_CHECK_IN_FORM_PATH}
                view={checkInForm}
              />
              <SentCheckInFormsLink href={CLIENT_SENT_CHECK_IN_FORMS_PATH} />
              <Link
                className={buttonVariants({ size: "sm", variant: "ghost" })}
                to={ownProgramDocumentPath()}
              >
                <Download aria-hidden="true" />
                PDF
                <span className="sr-only">{`: download version ${program.plan.versionNumber}`}</span>
              </Link>
            </>
          }
          actionsPlacement="below-title-on-phone"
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
