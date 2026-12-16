import {
  isRouteErrorResponse,
  useLoaderData,
  useRouteError,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { COACH_CLIENTS_PATH } from "~/bounded-contexts/clients/clients/public/paths";
import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import { COACH_PROGRAM_ROUTE_HANDLE } from "~/bounded-contexts/programs/training-programs/public/paths";
import { documentTitleOf } from "~/bounded-contexts/programs/training-programs/public/program-document";
import { CoachProgramDocument } from "~/bounded-contexts/programs/training-programs/ui/coach/document/coach-program-document";
import { ProgramDocumentNotice } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/program-document-page";
import { programDocumentLinks } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/program-document-links";
import { ClientNotFound } from "~/surfaces/coach-portal/sections/client-not-found";

const CLIENT_NOT_FOUND_STATUS = 404;

export async function loader(args: LoaderFunctionArgs) {
  return args.context
    .get(trainingProgramsContext)
    .coachProgramController.loadDocument(args, args.params);
}

export const links = programDocumentLinks;

export const handle = COACH_PROGRAM_ROUTE_HANDLE;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  {
    title:
      loaderData?.state === "document"
        ? `${documentTitleOf(
            loaderData.document.reading.content.header.title,
            loaderData.document.clientFirstName,
          )} · Version ${loaderData.document.plan.versionNumber} | Evoa`
        : "Program document | Evoa",
  },
];

export function ErrorBoundary() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === CLIENT_NOT_FOUND_STATUS) {
    return (
      <ProgramDocumentNotice
        backLabel="Back to clients"
        backTo={COACH_CLIENTS_PATH}
      >
        <ClientNotFound />
      </ProgramDocumentNotice>
    );
  }

  throw error;
}

export default function CoachClientProgramDocumentRoute() {
  return <CoachProgramDocument view={useLoaderData<typeof loader>()} />;
}
