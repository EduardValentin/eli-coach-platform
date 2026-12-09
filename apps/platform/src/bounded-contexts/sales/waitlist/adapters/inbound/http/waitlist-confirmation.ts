import type {
  ActionFunctionArgs,
  ClientActionFunctionArgs,
  LoaderFunctionArgs,
} from "react-router";

import { fetcherOutcomeOf } from "~/shared/http";

import {
  handleHttpErrorResponse,
  throwMethodNotAllowedResponse,
} from "~/shared/http/index.server";
import { waitlistContext } from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/context.server";
import { WAITLIST_CONFIRMATION_API_PATHS } from "~/bounded-contexts/sales/waitlist/public/paths";

export async function action({
  context,
  pattern,
  request,
}: ActionFunctionArgs) {
  return handleHttpErrorResponse(() => {
    if (request.method !== "POST") {
      throwMethodNotAllowedResponse({ allowedMethods: ["POST"] });
    }

    const { waitlistController } = context.get(waitlistContext);

    return isResolutionRoute(pattern)
      ? waitlistController.resolveConfirmationLink(request)
      : waitlistController.confirm(request);
  });
}

export function clientAction({ serverAction }: ClientActionFunctionArgs) {
  return fetcherOutcomeOf(serverAction);
}

export async function loader(_args: LoaderFunctionArgs) {
  return handleHttpErrorResponse(() => {
    throwMethodNotAllowedResponse({ allowedMethods: ["POST"] });
  });
}

function isResolutionRoute(pattern: string): boolean {
  const path = pattern.startsWith("/") ? pattern : `/${pattern}`;

  return path === WAITLIST_CONFIRMATION_API_PATHS.resolution;
}
