import {
  data,
  isRouteErrorResponse,
  useLoaderData,
  useParams,
  useRouteError,
  type HeadersArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { possessive } from "~/bounded-contexts/clients/client-resources/ui/shared/resources/resource-copy";
import { clientFullName } from "~/bounded-contexts/clients/clients/public/clients";
import { clientsContext } from "~/bounded-contexts/clients/public/request-context";
import { CoachCheckInForm } from "~/bounded-contexts/programs/check-in-forms/ui/coach/coach-check-in-form";
import { checkInFormsContext } from "~/bounded-contexts/programs/public/request-context";
import { ClientNotFound } from "~/surfaces/coach-portal/sections/client-not-found";

const NOT_FOUND_STATUS = 404;

export async function loader(args: LoaderFunctionArgs) {
  const { clientId, formId } = args.params;

  if (!clientId) {
    throw new Response("Not Found", { status: NOT_FOUND_STATUS });
  }

  const [client, form] = await Promise.all([
    args.context
      .get(clientsContext)
      .coachClientsController.loadClient(args, clientId),
    args.context
      .get(checkInFormsContext)
      .coachCheckInFormsController.loadClientCheckInForm(args, {
        clientId,
        formId,
      }),
  ]);

  return data(
    { client, form },
    {
      headers: { "Cache-Control": "private, no-store" },
      status: form.state === "not-found" ? NOT_FOUND_STATUS : 200,
    },
  );
}

export function headers({ loaderHeaders }: HeadersArgs) {
  return loaderHeaders;
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  {
    title:
      loaderData?.form.state === "form"
        ? `${possessive(loaderData.client.firstName)} check-in form | Evoa`
        : "Check-in form | Evoa",
  },
];

export function ErrorBoundary() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === NOT_FOUND_STATUS) {
    return <ClientNotFound />;
  }

  throw error;
}

export default function CoachClientCheckInFormRoute() {
  const { client, form } = useLoaderData<typeof loader>();
  const { formId = "" } = useParams();

  return (
    <CoachCheckInForm
      client={{
        clientId: client.clientId,
        firstName: client.firstName,
        name: clientFullName(client),
      }}
      formId={formId}
      view={form}
    />
  );
}
