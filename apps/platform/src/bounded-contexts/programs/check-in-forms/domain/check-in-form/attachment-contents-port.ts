import type { AttachmentKind } from "./check-in-form-attachment";

export type AttachmentContents =
  | { status: "accepted"; kind: AttachmentKind; bytes: Uint8Array }
  | { status: "refused"; refusal: "wrong-kind" | "unreadable" };

export interface AttachmentContentsPort {
  prepare(bytes: Uint8Array): Promise<AttachmentContents>;
}
