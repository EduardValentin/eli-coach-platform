import type { ScheduledWorkRunOutcome } from "./scheduled-work-run";

export interface ScheduledWorkRunsPort {
  started(run: { work: string; at: Date }): Promise<void>;
  finished(run: {
    work: string;
    at: Date;
    outcome: ScheduledWorkRunOutcome;
  }): Promise<void>;
}
