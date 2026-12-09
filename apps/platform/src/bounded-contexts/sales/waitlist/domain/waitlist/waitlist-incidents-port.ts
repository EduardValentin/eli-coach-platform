export interface WaitlistIncidentsPort {
  confirmationDeliveryFailed(): void;
  outcomeDeliveryFailed(): void;
  waitlistModeReadFailed(): void;
}
