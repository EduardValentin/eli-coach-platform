export type ProgramWorkStartDto = {
  clientId: string;
  workStartsAt: string | null;
};

export interface ProgramWorkStartFacade {
  programWorkStartOf(clientId: string): Promise<ProgramWorkStartDto>;
}
