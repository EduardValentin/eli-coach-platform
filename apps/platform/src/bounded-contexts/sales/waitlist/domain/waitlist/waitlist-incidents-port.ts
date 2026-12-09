export interface WaitlistIncidentsPort {
  confirmationDeliveryFailed(): void;
  earlierLinksReplacementFailed(): void;
  outcomeDeliveryFailed(): void;
  waitlistModeReadFailed(): void;
}
