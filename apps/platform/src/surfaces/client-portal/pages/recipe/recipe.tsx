import {
  useLoaderData,
  type LoaderFunctionArgs,
  type MetaFunction,
} from "react-router";

import { trainingProgramsContext } from "~/bounded-contexts/programs/public/request-context";
import { OwnRecipe } from "~/bounded-contexts/programs/training-programs/ui/client/recipe/own-recipe";
import { clientPortalPageMeta } from "~/surfaces/client-portal/shell/client-portal-meta";

export function loader(args: LoaderFunctionArgs) {
  return args.context
    .get(trainingProgramsContext)
    .ownProgramController.loadOwnRecipe(args, args.params.placedRecipeId);
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) =>
  clientPortalPageMeta(
    loaderData?.state === "recipe"
      ? `${loaderData.recipe.name} | Evoa`
      : "Recipe | Evoa",
  );

export default function ClientRecipeRoute() {
  const view = useLoaderData<typeof loader>();

  return <OwnRecipe view={view} />;
}
