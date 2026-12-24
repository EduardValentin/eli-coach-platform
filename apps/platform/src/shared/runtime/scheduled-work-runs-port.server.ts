export type ScheduledRunOutcome =
  | { kind: "succeeded"; itemsFailed: number | null }
  | { kind: "failed"; errorClass: string; errorCode: string | null };

export interface ScheduledWorkRunsPort {
  started(run: { work: string; at: string }): Promise<void>;
  finished(run: {
    work: string;
    at: string;
    outcome: ScheduledRunOutcome;
  }): Promise<void>;
}
