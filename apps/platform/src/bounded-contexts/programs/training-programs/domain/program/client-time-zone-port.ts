export interface ClientTimeZonePort {
  timeZoneOf(clientId: string): Promise<string | null>;
}
