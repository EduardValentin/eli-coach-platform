import type { SaveProgramDraftResult } from "./save-program-draft-use-case";

type ClientFailure = {
  clientId: string;
  error: unknown;
};

export type ProgramPublicationFailure =
  "threw" | "rejected" | "unconfirmed" | "no-contact";

type ProgramPublicationIncident = {
  clientId: string;
  programId: string;
  versionNumber: number;
  failure: ProgramPublicationFailure;
  cause?: unknown;
};

type SavedDraft = { clientId: string; versionNumber: number };

/** Kinds and counts only: what a warning says may name the client's allergies. */
export type PublishedWithWarnings = {
  clientId: string;
  versionNumber: number;
  warningCounts: Readonly<Record<string, number>>;
};

type RecipeSwapUndone = {
  clientId: string;
  versionNumber: number;
  /** An ISO calendar day. */
  day: string;
  placedRecipeId: string;
};

/** Ids only: a recipe's name, or why an alternative is not offered, may tell of the client's allergies. */
type RecipeSwapped = RecipeSwapUndone & { alternativeId: string };

type DraftSaveRefusal = {
  clientId: string;
  reason: "unreadable" | Exclude<SaveProgramDraftResult["status"], "saved">;
};

export interface ProgramIncidentsPort {
  programStartFailed(incident: ClientFailure): void;
  paidCoachingNotSettled(incident: ClientFailure): void;
  programPublicationEmailFailed(incident: ProgramPublicationIncident): void;
  programPublicationBellFailed(incident: ProgramPublicationIncident): void;
  programPublished(publication: PublishedWithWarnings): void;
  publicationWarningsNotCounted(
    incident: ClientFailure & { versionNumber: number },
  ): void;
  draftSaved(draft: SavedDraft): void;
  draftSaveRefused(refusal: DraftSaveRefusal): void;
  recipeSwapped(swap: RecipeSwapped): void;
  recipeSwapUndone(swap: RecipeSwapUndone): void;
  ownFormulaSaved(incident: { formulaId: string }): void;
  ownFormulaDeleted(incident: { formulaId: string }): void;
  ownFormulaCreationFailed(incident: { error: unknown }): void;
  ownFormulaEditFailed(incident: { formulaId: string; error: unknown }): void;
  ownFormulaDeletionFailed(incident: {
    formulaId: string;
    error: unknown;
  }): void;
}
