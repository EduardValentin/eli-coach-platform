import type { ProgramIncidentsPort } from "~/bounded-contexts/programs/training-programs/domain/program";
import type { LoggerPort } from "~/shared/logging/logger-port.server";
import {
  errorClassOf,
  errorCodeOf,
} from "~/shared/logging/error-fields.server";

export class ProgramIncidentsAdapter implements ProgramIncidentsPort {
  constructor(private readonly loggerPort: LoggerPort) {}

  programStartFailed({
    clientId,
    error,
  }: Parameters<ProgramIncidentsPort["programStartFailed"]>[0]) {
    this.loggerPort.error("Program could not be started; nothing was saved.", {
      clientId,
      errorCategory: "program_start_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
    });
  }

  paidCoachingNotSettled({
    clientId,
    error,
  }: Parameters<ProgramIncidentsPort["paidCoachingNotSettled"]>[0]) {
    this.loggerPort.error(
      "Her renewal could not be settled after the publication; the program stays published.",
      {
        clientId,
        errorCategory: "program_paid_coaching_settlement_failure",
        errorClass: errorClassOf(error),
        ...errorCodeOf(error),
      },
    );
  }

  programPublicationEmailFailed(
    incident: Parameters<
      ProgramIncidentsPort["programPublicationEmailFailed"]
    >[0],
  ) {
    this.loggerPort.error(
      "A program's publication email could not be delivered; the publication stands.",
      this.publicationFieldsOf(incident, "program_publication_email_failure"),
    );
  }

  programPublicationBellFailed(
    incident: Parameters<
      ProgramIncidentsPort["programPublicationBellFailed"]
    >[0],
  ) {
    this.loggerPort.error(
      "A program's publication bell item could not be recorded; the publication stands.",
      this.publicationFieldsOf(incident, "program_publication_bell_failure"),
    );
  }

  programPublished({
    clientId,
    versionNumber,
    warningCounts,
  }: Parameters<ProgramIncidentsPort["programPublished"]>[0]) {
    this.loggerPort.info("Program published.", {
      clientId,
      versionNumber,
      eventCategory: "program_published",
      warningCounts,
    });
  }

  publicationWarningsNotCounted({
    clientId,
    versionNumber,
    error,
  }: Parameters<ProgramIncidentsPort["publicationWarningsNotCounted"]>[0]) {
    this.loggerPort.error(
      "A publication's warnings could not be counted; the publication stands.",
      {
        clientId,
        versionNumber,
        errorCategory: "program_publication_warning_count_failure",
        errorClass: errorClassOf(error),
        ...errorCodeOf(error),
      },
    );
  }

  draftSaved({
    clientId,
    versionNumber,
  }: Parameters<ProgramIncidentsPort["draftSaved"]>[0]) {
    this.loggerPort.info("Program draft saved.", {
      clientId,
      versionNumber,
      eventCategory: "program_draft_saved",
    });
  }

  draftSaveRefused({
    clientId,
    reason,
  }: Parameters<ProgramIncidentsPort["draftSaveRefused"]>[0]) {
    this.loggerPort.warn("Program draft save refused.", {
      clientId,
      reason,
      eventCategory: "program_draft_save_refused",
    });
  }

  recipeSwapped({
    clientId,
    versionNumber,
    day,
    placedRecipeId,
    alternativeId,
  }: Parameters<ProgramIncidentsPort["recipeSwapped"]>[0]) {
    this.loggerPort.info("Recipe swapped.", {
      clientId,
      versionNumber,
      day,
      placedRecipeId,
      alternativeId,
      eventCategory: "program_recipe_swapped",
    });
  }

  recipeSwapUndone({
    clientId,
    versionNumber,
    day,
    placedRecipeId,
  }: Parameters<ProgramIncidentsPort["recipeSwapUndone"]>[0]) {
    this.loggerPort.info("Recipe swap undone.", {
      clientId,
      versionNumber,
      day,
      placedRecipeId,
      eventCategory: "program_recipe_swap_undone",
    });
  }

  ownFormulaSaved({
    formulaId,
  }: Parameters<ProgramIncidentsPort["ownFormulaSaved"]>[0]) {
    this.loggerPort.info("Own formula saved.", {
      eventCategory: "own_formula_saved",
      formulaId,
    });
  }

  ownFormulaDeleted({
    formulaId,
  }: Parameters<ProgramIncidentsPort["ownFormulaDeleted"]>[0]) {
    this.loggerPort.info("Own formula deleted.", {
      eventCategory: "own_formula_deleted",
      formulaId,
    });
  }

  ownFormulaCreationFailed({
    error,
  }: Parameters<ProgramIncidentsPort["ownFormulaCreationFailed"]>[0]) {
    this.loggerPort.error("Own formula could not be created.", {
      errorCategory: "own_formula_creation_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
    });
  }

  ownFormulaEditFailed({
    formulaId,
    error,
  }: Parameters<ProgramIncidentsPort["ownFormulaEditFailed"]>[0]) {
    this.loggerPort.error("Own formula edit could not be written.", {
      errorCategory: "own_formula_edit_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
      formulaId,
    });
  }

  ownFormulaDeletionFailed({
    formulaId,
    error,
  }: Parameters<ProgramIncidentsPort["ownFormulaDeletionFailed"]>[0]) {
    this.loggerPort.error("Own formula could not be deleted.", {
      errorCategory: "own_formula_deletion_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
      formulaId,
    });
  }

  private publicationFieldsOf(
    {
      clientId,
      programId,
      versionNumber,
      failure,
      cause,
    }: Parameters<ProgramIncidentsPort["programPublicationBellFailed"]>[0],
    errorCategory: string,
  ) {
    return {
      clientId,
      programId,
      versionNumber,
      errorCategory,
      failure,
      ...(failure === "threw" && {
        errorClass: errorClassOf(cause),
        ...errorCodeOf(cause),
      }),
    };
  }
}
