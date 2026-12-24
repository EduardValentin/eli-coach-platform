export type ScheduledWorkRunOutcome =
  | { kind: "succeeded"; itemsFailed: number | null }
  | { kind: "failed"; errorClass: string; errorCode: string | null };
