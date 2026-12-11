export type ClientBellItemDto = {
  clientId: string;
  kind: string;
  facts: Readonly<Record<string, string | number>>;
  onceKey: string;
  arrivedAt: string;
};

export interface ClientBellFacade {
  record(dto: ClientBellItemDto): Promise<void>;
}
