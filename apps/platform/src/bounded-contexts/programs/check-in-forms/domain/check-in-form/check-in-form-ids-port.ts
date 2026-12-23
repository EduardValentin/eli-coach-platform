export interface CheckInFormIdsPort {
  generate(): string;
  /** The one send identity of the form she sends after `sentForms` sent ones. */
  sendIdAfter(sent: { clientId: string; sentForms: number }): string;
}
