type ScheduledWorkRunOutcomeDto =
  | { kind: "succeeded"; itemsFailed: number | null }
  | { kind: "failed"; errorClass: string; errorCode: string | null };

export interface ScheduledWorkRunsFacade {
  started(run: { work: string; at: Date }): Promise<void>;
  finished(run: {
    work: string;
    at: Date;
    outcome: ScheduledWorkRunOutcomeDto;
  }): Promise<void>;
}
