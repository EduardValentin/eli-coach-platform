export type PublishedProgramDto = { programId: string; dayOne: string };

export interface PublishedProgramFacade {
  publishedProgramOf(clientId: string): Promise<PublishedProgramDto | null>;
}
