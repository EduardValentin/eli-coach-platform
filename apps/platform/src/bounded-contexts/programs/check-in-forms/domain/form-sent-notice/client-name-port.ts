export interface ClientNamePort {
  /** Null when her record is not found; empty when it holds no name to show. */
  fullNameOf(clientId: string): Promise<string | null>;
}
