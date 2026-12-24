import type { Program } from "./program";

export type ProgramAddition = "added" | "client-has-program";

export type DraftWrite = { program: Program; expectedUpdatedAt: Date };

export type DraftSaveOutcome = "saved" | "changed-elsewhere";

export type DraftPublishOutcome = "published" | "changed-elsewhere";

export type DraftProgramRemoval = "removed" | "not-a-draft";

export type DraftAddition = "added" | "draft-exists";

export type PublishedProgramOfClient = {
  clientId: string;
  programId: string;
  dayOne: Date;
};

export interface ProgramStorePort {
  findByClientId(clientId: string): Promise<Program | null>;
  listPublished(): Promise<PublishedProgramOfClient[]>;
  add(program: Program): Promise<ProgramAddition>;
  addDraft(program: Program): Promise<DraftAddition>;
  saveDraft(write: DraftWrite): Promise<DraftSaveOutcome>;
  publishDraft(write: DraftWrite): Promise<DraftPublishOutcome>;
  removeDraft(program: Program): Promise<DraftProgramRemoval>;
}
