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
import { checkInFormsContext } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/context.server";

export async function action(args: ActionFunctionArgs) {
  return handleHttpErrorResponse(() => {
    if (args.request.method !== "DELETE") {
      throwMethodNotAllowedResponse({ allowedMethods: ["GET", "DELETE"] });
    }

    return args.context
      .get(checkInFormsContext)
      .checkInFormAttachmentsController.remove(args, args.params.attachmentId);
  });
}

export async function loader(args: LoaderFunctionArgs) {
  return handleHttpErrorResponse(() =>
    args.context
      .get(checkInFormsContext)
      .checkInFormAttachmentsController.open(args, args.params.attachmentId),
  );
}

export function clientAction({ serverAction }: ClientActionFunctionArgs) {
  return fetcherOutcomeOf(serverAction);
}
