import {
  CLIENT_PORTAL_PATH,
  COACH_PORTAL_ROUTE_SEGMENT,
  type PortalRouteHandle,
} from "../../../access/public/paths";
import {
  COACH_CLIENTS_ROUTE_SEGMENT,
  coachClientPath,
} from "../../../clients/public/paths";
import type { Weekday } from "../domain/program";

const PROGRAM_SETUP_SEGMENT = "program/new";

const PROGRAM_SEGMENT = "program";

const PROGRAM_DRAFT_SEGMENT = `${PROGRAM_SEGMENT}/draft`;

const PROGRAM_PUBLICATION_SEGMENT = `${PROGRAM_SEGMENT}/publication`;

const PROGRAM_DRAFT_DISCARD_SEGMENT = `${PROGRAM_DRAFT_SEGMENT}/discard`;

const PROGRAM_VERSIONS_SEGMENT = `${PROGRAM_SEGMENT}/versions`;

const PROGRAM_DOCUMENT_SEGMENT = `${PROGRAM_SEGMENT}/document`;

const COACH_CLIENTS_API = "/api/coach/clients";

const OWN_FORMULAS_API = "/api/coach/resting-rate-formulas";

const CLIENT_PROGRAM_API = "/api/client/program";

const WHAT_CHANGED_DISMISSAL_SEGMENT = "what-changed-dismissal";

const RECIPE_SWAPS_SEGMENT = "recipe-swaps";

const OWN_WHAT_CHANGED_DISMISSAL = new RegExp(
  `${CLIENT_PROGRAM_API}/versions/[^/]+/${WHAT_CHANGED_DISMISSAL_SEGMENT}$`,
);

export const CLIENT_PROGRAM_ROUTE_SEGMENT = PROGRAM_SEGMENT;

export const CLIENT_PROGRAM_PATH = `${CLIENT_PORTAL_PATH}/${CLIENT_PROGRAM_ROUTE_SEGMENT}`;

export const CLIENT_PROGRAM_DOCUMENT_ROUTE_SEGMENT = `${PROGRAM_DOCUMENT_SEGMENT}/:version?`;

const CLIENT_EXERCISES_SEGMENT = "exercises";

export const CLIENT_EXERCISES_PATH = `${CLIENT_PORTAL_PATH}/${CLIENT_EXERCISES_SEGMENT}`;

export const CLIENT_EXERCISE_ROUTE_SEGMENT = `${CLIENT_EXERCISES_SEGMENT}/:exerciseId`;

const CLIENT_RECIPES_SEGMENT = "recipes";

export const CLIENT_RECIPES_PATH = `${CLIENT_PORTAL_PATH}/${CLIENT_RECIPES_SEGMENT}`;

export const CLIENT_RECIPE_ROUTE_SEGMENT = `${CLIENT_RECIPES_SEGMENT}/:placedRecipeId`;

/** The names a program page keeps its reader's week, day and view under in its address. */
export const PROGRAM_VIEW_QUERY = {
  week: "week",
  day: "day",
  view: "view",
} as const;

export const NUTRITION_VIEW = "nutrition";

/** The names her recipe page reads the version and the week she came from under. */
export const OWN_RECIPE_QUERY = {
  version: "version",
  week: PROGRAM_VIEW_QUERY.week,
} as const;

export type OwnRecipeAddress = {
  placedRecipeId: string;
  versionNumber: number;
  week: number | null;
};

export type ProgramDay = { week: number | null; day: Weekday };

export const PROGRAM_SETUP_ROUTE_SEGMENT = `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId/${PROGRAM_SETUP_SEGMENT}`;

export const PROGRAM_PAGE_ROUTE_SEGMENT = `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId/${PROGRAM_SEGMENT}`;

const PROGRAM_TEXTS_SEGMENT = "texts";

export const PROGRAM_BUILDER_ROUTE_SEGMENT = `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId/${PROGRAM_DRAFT_SEGMENT}/${PROGRAM_TEXTS_SEGMENT}?`;

export const PROGRAM_DOCUMENT_ROUTE_SEGMENT = `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId/${PROGRAM_DOCUMENT_SEGMENT}/:version`;

export const COACH_PROGRAM_ROUTE_HANDLE = {
  portal: COACH_PORTAL_ROUTE_SEGMENT,
} satisfies PortalRouteHandle;

export const TRAINING_PROGRAMS_API_PATHS = {
  programDraft: `${COACH_CLIENTS_API}/:clientId/${PROGRAM_DRAFT_SEGMENT}`,
  programPublication: `${COACH_CLIENTS_API}/:clientId/${PROGRAM_PUBLICATION_SEGMENT}`,
  programDraftDiscard: `${COACH_CLIENTS_API}/:clientId/${PROGRAM_DRAFT_DISCARD_SEGMENT}`,
  programVersionStart: `${COACH_CLIENTS_API}/:clientId/${PROGRAM_VERSIONS_SEGMENT}`,
  ownFormulas: OWN_FORMULAS_API,
  ownFormula: `${OWN_FORMULAS_API}/:formulaId`,
  ownExerciseVideo: `${CLIENT_PROGRAM_API}/exercises/:exerciseId/video/:videoId`,
  ownRecipePhoto: `${CLIENT_PROGRAM_API}/recipes/:recipeId/photo/:photoId`,
  ownWhatChangedDismissal: `${CLIENT_PROGRAM_API}/versions/:version/${WHAT_CHANGED_DISMISSAL_SEGMENT}`,
  ownRecipeSwap: `${CLIENT_PROGRAM_API}/versions/:version/${RECIPE_SWAPS_SEGMENT}`,
} as const;

export function programSetupPath(clientId: string): string {
  return `${coachClientPath(clientId)}/${PROGRAM_SETUP_SEGMENT}`;
}

export function programPagePath(clientId: string): string {
  return `${coachClientPath(clientId)}/${PROGRAM_SEGMENT}`;
}

export function programDocumentPath(
  clientId: string,
  versionNumber: number,
): string {
  return `${coachClientPath(clientId)}/${PROGRAM_DOCUMENT_SEGMENT}/${versionNumber}`;
}

export function programBuilderPath(clientId: string): string {
  return `${coachClientPath(clientId)}/${PROGRAM_DRAFT_SEGMENT}`;
}

export function programTextsPath(clientId: string): string {
  return `${programBuilderPath(clientId)}/${PROGRAM_TEXTS_SEGMENT}`;
}

export function programDraftSavePath(clientId: string): string {
  return `${COACH_CLIENTS_API}/${encodeURIComponent(clientId)}/${PROGRAM_DRAFT_SEGMENT}`;
}

export function programPublicationPath(clientId: string): string {
  return `${COACH_CLIENTS_API}/${encodeURIComponent(clientId)}/${PROGRAM_PUBLICATION_SEGMENT}`;
}

export function programDraftDiscardPath(clientId: string): string {
  return `${COACH_CLIENTS_API}/${encodeURIComponent(clientId)}/${PROGRAM_DRAFT_DISCARD_SEGMENT}`;
}

export function programVersionStartPath(clientId: string): string {
  return `${COACH_CLIENTS_API}/${encodeURIComponent(clientId)}/${PROGRAM_VERSIONS_SEGMENT}`;
}

export function ownFormulasPath(): string {
  return OWN_FORMULAS_API;
}

export function ownFormulaPath(formulaId: string): string {
  return `${OWN_FORMULAS_API}/${encodeURIComponent(formulaId)}`;
}

export function ownProgramDocumentPath(versionNumber?: number): string {
  const document = `${CLIENT_PORTAL_PATH}/${PROGRAM_DOCUMENT_SEGMENT}`;

  return versionNumber === undefined
    ? document
    : `${document}/${versionNumber}`;
}

export function ownExercisePath(exerciseId: string): string {
  return `${CLIENT_PORTAL_PATH}/${CLIENT_EXERCISES_SEGMENT}/${encodeURIComponent(exerciseId)}`;
}

export function ownExerciseVideoPath(
  exerciseId: string,
  videoId: string,
): string {
  return `${CLIENT_PROGRAM_API}/exercises/${encodeURIComponent(exerciseId)}/video/${encodeURIComponent(videoId)}`;
}

/** A week of `null` is the current week, which the address leaves out. */
export function ownRecipePath({
  placedRecipeId,
  versionNumber,
  week,
}: OwnRecipeAddress): string {
  const query = new URLSearchParams({
    [OWN_RECIPE_QUERY.version]: String(versionNumber),
  });
  if (week !== null) query.set(OWN_RECIPE_QUERY.week, String(week));

  return `${CLIENT_RECIPES_PATH}/${encodeURIComponent(placedRecipeId)}?${query}`;
}

/** Her program page on the Nutrition view of the day, in the current week when the week is `null`. */
export function ownProgramNutritionPath({ week, day }: ProgramDay): string {
  const query = new URLSearchParams();
  if (week !== null) query.set(PROGRAM_VIEW_QUERY.week, String(week));
  query.set(PROGRAM_VIEW_QUERY.day, day);
  query.set(PROGRAM_VIEW_QUERY.view, NUTRITION_VIEW);

  return `${CLIENT_PROGRAM_PATH}?${query}`;
}

export function ownRecipePhotoPath(recipeId: string, photoId: string): string {
  return `${CLIENT_PROGRAM_API}/recipes/${encodeURIComponent(recipeId)}/photo/${encodeURIComponent(photoId)}`;
}

export function ownWhatChangedDismissalPath(versionNumber: number): string {
  return `${CLIENT_PROGRAM_API}/versions/${versionNumber}/${WHAT_CHANGED_DISMISSAL_SEGMENT}`;
}

export function ownRecipeSwapPath(versionNumber: number): string {
  return `${CLIENT_PROGRAM_API}/versions/${versionNumber}/${RECIPE_SWAPS_SEGMENT}`;
}

/** True for the dismissal path of any version, whatever stands in front of it. */
export function isOwnWhatChangedDismissalPath(
  path: string | undefined,
): boolean {
  return path !== undefined && OWN_WHAT_CHANGED_DISMISSAL.test(path);
}
