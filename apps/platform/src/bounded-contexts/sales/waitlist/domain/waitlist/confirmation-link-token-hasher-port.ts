export interface ConfirmationLinkTokenHasherPort {
  sha256(rawToken: string): string;
}
