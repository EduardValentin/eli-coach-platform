import {
  useLoaderData,
  type HeadersArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
  type ShouldRevalidateFunction,
} from "react-router";

import {
  CHECK_IN_FORMS_API_PATHS,
  CLIENT_SENT_CHECK_IN_FORMS_PATH,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { CheckInFormScreen } from "~/bounded-contexts/programs/check-in-forms/ui/client/check-in-form-screen";
import { CLIENT_CHECK_INS_PATH } from "~/bounded-contexts/clients/check-ins/public/paths";
import { checkInFormsContext } from "~/bounded-contexts/programs/public/request-context";
import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

export function loader(args: LoaderFunctionArgs) {
  return args.context
    .get(checkInFormsContext)
    .ownCheckInFormController.loadOwnCheckInFormPage(args);
}

export function headers({ loaderHeaders }: HeadersArgs) {
  return loaderHeaders;
}

export const shouldRevalidate: ShouldRevalidateFunction = ({
  defaultShouldRevalidate,
  formAction,
}) =>
  formAction === CHECK_IN_FORMS_API_PATHS.submissions ||
  formAction === CHECK_IN_FORMS_API_PATHS.unfinished ||
  formAction?.startsWith(CHECK_IN_FORMS_API_PATHS.attachments)
    ? false
    : defaultShouldRevalidate;

export const meta: MetaFunction = () =>
  clientPortalPageMeta("Check-in form | Evoa");

export default function ClientCheckInFormRoute() {
  const view = useLoaderData<typeof loader>();

  return (
    <CheckInFormScreen
      checkInCallsHref={CLIENT_CHECK_INS_PATH}
      programHref={CLIENT_PROGRAM_PATH}
      sentFormsHref={CLIENT_SENT_CHECK_IN_FORMS_PATH}
      view={view}
    />
  );
}
