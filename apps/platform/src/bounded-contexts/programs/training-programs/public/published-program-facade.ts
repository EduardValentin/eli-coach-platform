export type PublishedProgramDto = { programId: string; dayOne: string };

export type ClientPublishedProgramDto = PublishedProgramDto & {
  clientId: string;
};

export interface PublishedProgramFacade {
  publishedProgramOf(clientId: string): Promise<PublishedProgramDto | null>;
  publishedPrograms(): Promise<ClientPublishedProgramDto[]>;
}
