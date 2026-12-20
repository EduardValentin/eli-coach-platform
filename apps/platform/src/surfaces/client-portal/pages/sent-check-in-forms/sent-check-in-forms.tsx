import {
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { SentCheckInFormsScreen } from "~/bounded-contexts/programs/check-in-forms/ui/client/sent-forms/sent-check-in-forms-screen";
import { checkInFormsContext } from "~/bounded-contexts/programs/public/request-context";
import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

export function loader(args: LoaderFunctionArgs) {
  return args.context
    .get(checkInFormsContext)
    .ownSentCheckInFormsController.loadOwnSentCheckInForms(args);
}

export const meta: MetaFunction = () =>
  clientPortalPageMeta("Sent check-in forms | Evoa");

export default function ClientSentCheckInFormsRoute() {
  const view = useLoaderData<typeof loader>();

  return (
    <SentCheckInFormsScreen programHref={CLIENT_PROGRAM_PATH} view={view} />
  );
}
