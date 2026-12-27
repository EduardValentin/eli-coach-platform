import { ClipboardCheck } from "lucide-react";
import {
  useLoaderData,
  type ClientLoaderFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
  type ShouldRevalidateFunctionArgs,
} from "react-router";

import { isCoachCheckInFormOpeningPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import {
  LATEST_FORM_PANEL_TITLE,
  LatestFormPanel,
} from "~/bounded-contexts/programs/check-in-forms/ui/coach/latest-form-panel";
import { useLatestFormPanel } from "~/bounded-contexts/programs/check-in-forms/ui/coach/use-latest-form-panel";
import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import { COACH_PROGRAM_ROUTE_HANDLE } from "~/bounded-contexts/programs/training-programs/public/paths";
import { modeOfPath } from "~/bounded-contexts/programs/training-programs/ui/coach/program/editor-mode";
import {
  builderDocumentTitle,
  builderPlaceTitle,
  ProgramBuilderView,
} from "~/bounded-contexts/programs/training-programs/ui/coach/program/program-builder";
import { draftSaveLanded } from "~/bounded-contexts/programs/training-programs/ui/coach/program/program-draft-save-requests";

export function loader(args: LoaderFunctionArgs) {
  return args.context
    .get(trainingProgramsContext)
    .coachProgramController.loadDraft(args, args.params.clientId);
}

export async function clientLoader({
  params,
  serverLoader,
}: ClientLoaderFunctionArgs) {
  if (params.clientId) await draftSaveLanded(params.clientId);

  return serverLoader<typeof loader>();
}

// Moving between Structure and Texts, and recording that the coach opened a
// check-in form, keep the builder and its unsaved draft.
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  currentParams,
  nextParams,
  formMethod,
  formAction,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  const switchesMode =
    formMethod === undefined &&
    currentParams.clientId === nextParams.clientId &&
    modeOfPath(currentUrl.pathname) !== modeOfPath(nextUrl.pathname);
  const recordsFormOpening =
    formAction !== undefined && isCoachCheckInFormOpeningPath(formAction);

  return switchesMode || recordsFormOpening ? false : defaultShouldRevalidate;
}

export const handle = COACH_PROGRAM_ROUTE_HANDLE;

export const meta: MetaFunction<typeof loader> = ({ loaderData, location }) => {
  if (!loaderData) return [{ title: "Program | Evoa" }];
  const mode = modeOfPath(location.pathname);
  const placeTitle = builderPlaceTitle(loaderData, {
    hash: location.hash,
    mode,
  });

  return [{ title: builderDocumentTitle(placeTitle, loaderData.client, mode) }];
};

export default function CoachClientProgramBuilderRoute() {
  const view = useLoaderData<typeof loader>();
  const latestForm = useLatestFormPanel(view.client.clientId);

  return (
    <ProgramBuilderView
      sidePanel={{
        label: LATEST_FORM_PANEL_TITLE,
        icon: ClipboardCheck,
        open: latestForm.open,
        onToggle: latestForm.toggle,
        onClose: latestForm.close,
        render: (presentation) => (
          <LatestFormPanel
            client={view.client}
            onClose={latestForm.close}
            onRetry={latestForm.retry}
            presentation={presentation}
            reading={latestForm.reading}
          />
        ),
      }}
      view={view}
    />
  );
}
