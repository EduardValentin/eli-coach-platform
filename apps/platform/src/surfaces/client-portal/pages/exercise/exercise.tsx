import {
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import { OwnExercise } from "~/bounded-contexts/programs/training-programs/ui/client/exercise/own-exercise";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

export function loader(args: LoaderFunctionArgs) {
  return args.context
    .get(trainingProgramsContext)
    .ownProgramController.loadOwnExercise(args, args.params.exerciseId);
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) =>
  clientPortalPageMeta(
    loaderData?.state === "exercise"
      ? `${loaderData.exercise.name} | Evoa`
      : "Exercise | Evoa",
  );

export default function ClientExerciseRoute() {
  const view = useLoaderData<typeof loader>();

  return <OwnExercise view={view} />;
}
