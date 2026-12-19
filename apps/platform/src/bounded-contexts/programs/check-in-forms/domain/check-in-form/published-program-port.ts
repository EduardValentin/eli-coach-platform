export type PublishedProgram = { programId: string; dayOne: Date };

export interface PublishedProgramPort {
  findFor(clientId: string): Promise<PublishedProgram | null>;
}
