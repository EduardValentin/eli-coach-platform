import type { ProgramPublicationOrder } from "./program-publication-order";

export interface ProgramBellPort {
  programPublished(item: {
    clientId: string;
    programId: string;
    versionNumber: number;
    publication: ProgramPublicationOrder;
    at: Date;
  }): Promise<void>;
}
