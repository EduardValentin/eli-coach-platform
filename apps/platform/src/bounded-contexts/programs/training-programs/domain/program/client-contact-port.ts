export interface ClientContactPort {
  contactOf(clientId: string): Promise<{
    firstName: string;
    email: string;
  } | null>;
}
