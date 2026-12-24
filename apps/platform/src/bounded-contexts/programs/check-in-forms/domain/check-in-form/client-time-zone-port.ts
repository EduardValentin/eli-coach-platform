export interface ClientTimeZonePort {
  /** Null for a client nobody knows. */
  timeZoneOf(clientId: string): Promise<string | null>;
}
