import type { Program } from "./program";

export type ProgramAddition = "added" | "client-has-program";

export type DraftWrite = { program: Program; expectedUpdatedAt: Date };

export type DraftSaveOutcome = "saved" | "changed-elsewhere";

export type DraftPublishOutcome = "published" | "changed-elsewhere";

export type DraftProgramRemoval = "removed" | "not-a-draft";

export type DraftAddition = "added" | "draft-exists";

export interface ProgramStorePort {
  findByClientId(clientId: string): Promise<Program | null>;
  add(program: Program): Promise<ProgramAddition>;
  addDraft(program: Program): Promise<DraftAddition>;
  saveDraft(write: DraftWrite): Promise<DraftSaveOutcome>;
  publishDraft(write: DraftWrite): Promise<DraftPublishOutcome>;
  removeDraftProgram(program: Program): Promise<DraftProgramRemoval>;
}
