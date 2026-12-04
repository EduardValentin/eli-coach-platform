export interface ProgramWorkStartPort {
  workStartOf(clientId: string): Promise<Date | null>;
}
