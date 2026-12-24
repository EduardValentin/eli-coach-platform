export type ScheduledRunOutcome =
  | { kind: "succeeded"; itemsFailed: number | null }
  | { kind: "failed"; errorClass: string; errorCode: string | null };

export interface ScheduledWorkRunsPort {
  started(run: { work: string; at: Date }): Promise<void>;
  finished(run: {
    work: string;
    at: Date;
    outcome: ScheduledRunOutcome;
  }): Promise<void>;
}
