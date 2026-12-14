export interface WaitlistIncidentsPort {
  confirmationDeliveryFailed(): void;
  earlierLinksReplacementFailed(): void;
  outcomeDeliveryFailed(): void;
  promoSignupsReadFailed(): void;
  waitlistModeReadFailed(): void;
}
