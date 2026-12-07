import {
  isRouteErrorResponse,
  useLoaderData,
  useRouteError,
  type LoaderFunctionArgs,
  type MetaFunction,
  type ShouldRevalidateFunctionArgs,
} from "react-router";

import { possessive } from "~/bounded-contexts/clients/client-resources/ui/shared/resources/resource-copy";
import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import { CoachProgram } from "~/bounded-contexts/programs/training-programs/ui/coach/program/coach-program";
import { ClientNotFound } from "~/surfaces/coach-portal/sections/client-not-found";

const CLIENT_NOT_FOUND_STATUS = 404;

export async function loader(args: LoaderFunctionArgs) {
  return args.context
    .get(trainingProgramsContext)
    .coachProgramController.loadProgramPage(args, args.params.clientId);
}

/** Choosing a week or a day changes only the address's search, and the page already holds every week. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  const onlySearchChanged =
    formMethod === undefined &&
    currentUrl.pathname === nextUrl.pathname &&
    currentUrl.search !== nextUrl.search;

  return onlySearchChanged ? false : defaultShouldRevalidate;
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  {
    title: loaderData
      ? `${possessive(loaderData.client.firstName)} program | Evoa`
      : "Program | Evoa",
  },
];

export function ErrorBoundary() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === CLIENT_NOT_FOUND_STATUS) {
    return <ClientNotFound />;
  }

  throw error;
}

export default function CoachClientProgramRoute() {
  return <CoachProgram view={useLoaderData<typeof loader>()} />;
}
