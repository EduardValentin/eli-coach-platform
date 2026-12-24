export type EmailAttachment = {
  content: Uint8Array;
  contentType: string;
  filename: string;
};

export type ProductEmailCommand = {
  attachments?: readonly EmailAttachment[];
  html: string;
  idempotencyKey?: string;
  /** Left out, replies go to the product's address; null names no reply-to at all. */
  replyTo?: string | null;
  subject: string;
  text: string;
  to: string;
};

export type ProductEmailResult =
  | { kind: "sent"; providerMessageId: string }
  | { kind: "rejected"; reason: string }
  | { kind: "unconfirmed" };

export interface ProductEmailPort {
  readonly provider: string;
  send(command: ProductEmailCommand): Promise<ProductEmailResult>;
}
