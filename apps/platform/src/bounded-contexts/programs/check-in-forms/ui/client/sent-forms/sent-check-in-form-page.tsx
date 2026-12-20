import { pwaSurfaceDefinitions } from "~/shared/pwa";
import {
  useLoaderData,
  type HeadersArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { checkInFormsContext } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/context.server";

import { SentCheckInFormScreen } from "./sent-check-in-form-screen";

export function loader(args: LoaderFunctionArgs) {
  return args.context
    .get(checkInFormsContext)
    .ownSentCheckInFormsController.loadOwnSentCheckInForm(
      args,
      args.params.formId,
    );
}

export function headers({ loaderHeaders }: HeadersArgs) {
  return loaderHeaders;
}

export const meta: MetaFunction = () => [
  { title: "Sent check-in form | Evoa" },
  { name: "description", content: pwaSurfaceDefinitions.client.description },
  { name: "theme-color", content: pwaSurfaceDefinitions.client.themeColor },
];

export default function ClientSentCheckInFormRoute() {
  const view = useLoaderData<typeof loader>();

  return <SentCheckInFormScreen view={view} />;
}
