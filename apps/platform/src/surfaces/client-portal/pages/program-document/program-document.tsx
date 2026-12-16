import {
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import { documentTitleOf } from "~/bounded-contexts/programs/training-programs/public/program-document";
import { OwnProgramDocument } from "~/bounded-contexts/programs/training-programs/ui/client/document/own-program-document";
import { programDocumentLinks } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/program-document-links";
import { subscriptionsContext } from "~/bounded-contexts/sales/public/request-context";
import { useAwaitedProgramText } from "~/bounded-contexts/sales/subscriptions/ui/client/status/program-on-its-way";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

export async function loader(args: LoaderFunctionArgs) {
  const answer = await args.context
    .get(trainingProgramsContext)
    .ownProgramController.loadOwnDocument(args, args.params.version);
  if (!("state" in answer) || answer.state !== "awaiting") return answer;

  const programStatus = await args.context
    .get(subscriptionsContext)
    .subscriptionController.loadProgramStatus(args);

  return { ...answer, programStatus };
}

export const links = programDocumentLinks;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) =>
  clientPortalPageMeta(
    loaderData?.state === "document"
      ? `${documentTitleOf(
          loaderData.document.reading.content.header.title,
          loaderData.document.clientFirstName,
        )} · Version ${loaderData.document.plan.versionNumber} | Evoa`
      : "Program document | Evoa",
  );

export default function ClientProgramDocumentRoute() {
  const view = useLoaderData<typeof loader>();
  const awaitedText = useAwaitedProgramText(
    "programStatus" in view ? view.programStatus : null,
  );

  return <OwnProgramDocument awaitedText={awaitedText} view={view} />;
}
