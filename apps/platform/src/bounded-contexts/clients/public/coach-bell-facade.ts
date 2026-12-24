export type CoachBellItemDto = {
  kind: string;
  facts: Readonly<Record<string, string | number>>;
  onceKey: string;
  arrivedAt: string;
};

export interface CoachBellFacade {
  record(dto: CoachBellItemDto): Promise<void>;
}
