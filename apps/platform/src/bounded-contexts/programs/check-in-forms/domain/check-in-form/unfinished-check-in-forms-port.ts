import type { UnfinishedCheckInForm } from "./unfinished-check-in-form";

export interface UnfinishedCheckInFormsPort {
  findOf(clientId: string): Promise<UnfinishedCheckInForm | null>;
  /** Replaces her unfinished form whole. */
  keep(form: UnfinishedCheckInForm): Promise<void>;
  /** Restarts the 30 days; starts an empty unfinished form when she has none. */
  noteChange(change: {
    clientId: string;
    sendId: string;
    at: Date;
  }): Promise<void>;
  removeOf(clientId: string): Promise<void>;
  /** Deletes every unfinished form last changed at or before the moment. */
  removeChangedUntil(moment: Date): Promise<void>;
}
