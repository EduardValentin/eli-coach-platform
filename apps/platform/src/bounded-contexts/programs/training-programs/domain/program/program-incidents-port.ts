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

type DraftSaveRefusal = {
  clientId: string;
  reason: "unreadable" | Exclude<SaveProgramDraftResult["status"], "saved">;
};

export interface ProgramIncidentsPort {
  programStartFailed(incident: ClientFailure): void;
  paidCoachingNotSettled(incident: ClientFailure): void;
  programPublicationEmailFailed(incident: ProgramPublicationIncident): void;
  programPublicationBellFailed(incident: ProgramPublicationIncident): void;
  draftSaved(draft: SavedDraft): void;
  draftSaveRefused(refusal: DraftSaveRefusal): void;
}
