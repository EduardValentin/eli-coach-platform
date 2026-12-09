export interface ConfirmationLinkTokenGeneratorPort {
  create(): { rawToken: string; sha256: string };
}
