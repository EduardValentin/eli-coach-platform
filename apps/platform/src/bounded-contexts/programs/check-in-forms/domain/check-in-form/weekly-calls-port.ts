import type { WeeklyCall } from "./form-turn";

export interface WeeklyCallsPort {
  nextAfter(query: {
    clientId: string;
    after: Date;
  }): Promise<WeeklyCall | null>;
}
