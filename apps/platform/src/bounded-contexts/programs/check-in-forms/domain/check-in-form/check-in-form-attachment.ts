const ACCEPTED_ATTACHMENT_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_FORM = 10;
export const MAX_UNSENT_ATTACHMENTS_PER_CLIENT = 30;
const MAX_FILE_NAME_LENGTH = 255;
const UNSENT_ATTACHMENT_LIFETIME_MS = 24 * 60 * 60 * 1000;

export type AttachmentKind = "image" | "pdf";

export type AttachmentRefusal =
  | "wrong-kind"
  | "too-large"
  | "unreadable"
  | "too-many"
  | "already-sent"
  | "no-program"
  | "coaching-ended";

export type AttachmentsProblem =
  | { reason: "too-many" }
  | { reason: "repeated" }
  | { reason: "gone"; attachmentIds: string[] };

export type AttachmentReference = { storageKey: string; keyId: string };

type CheckInFormAttachmentSnapshot = {
  id: string;
  clientId: string;
  sendId: string;
  formId: string | null;
  position: number | null;
  kind: AttachmentKind;
  fileName: string;
  sizeBytes: number;
  storedAt: Date;
  reference: AttachmentReference;
};

export class CheckInFormAttachment {
  private constructor(
    private readonly snapshot: CheckInFormAttachmentSnapshot,
  ) {}

  static added(
    adding: Omit<CheckInFormAttachmentSnapshot, "formId" | "position">,
  ): CheckInFormAttachment {
    return new CheckInFormAttachment({
      ...adding,
      formId: null,
      position: null,
    });
  }

  static reconstitute(
    snapshot: CheckInFormAttachmentSnapshot,
  ): CheckInFormAttachment {
    return new CheckInFormAttachment(snapshot);
  }

  /** The latest moment an unsent attachment can have been stored and be gone now. */
  static lastStoredAtGoneAt(now: Date): Date {
    return new Date(now.getTime() - UNSENT_ATTACHMENT_LIFETIME_MS);
  }

  static declaredRefusalOf(file: {
    type: string;
    size: number;
  }): "wrong-kind" | "too-large" | null {
    if (file.type !== "" && !ACCEPTED_ATTACHMENT_TYPES.includes(file.type)) {
      return "wrong-kind";
    }

    return file.size > MAX_ATTACHMENT_BYTES ? "too-large" : null;
  }

  static fileNameOf(given: string): string {
    const lastPart = given.slice(
      Math.max(given.lastIndexOf("/"), given.lastIndexOf("\\")) + 1,
    );
    const printable = lastPart.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "");
    const cut = [...printable.trim()].slice(0, MAX_FILE_NAME_LENGTH).join("");

    return cut.trim() || "file";
  }

  static listedProblemOf(listing: {
    listed: readonly string[];
    sendable: readonly string[];
  }): AttachmentsProblem | null {
    if (listing.listed.length > MAX_ATTACHMENTS_PER_FORM) {
      return { reason: "too-many" };
    }
    if (new Set(listing.listed).size !== listing.listed.length) {
      return { reason: "repeated" };
    }
    const gone = listing.listed.filter((id) => !listing.sendable.includes(id));

    return gone.length > 0 ? { reason: "gone", attachmentIds: gone } : null;
  }

  /** What it is to someone asking for it: a gone file is nobody's, one that is not hers is refused. */
  standingFor(asker: {
    clientId: string | null;
    now: Date;
  }): "visible" | "gone" | "refused" {
    if (this.isGoneAt(asker.now)) {
      return "gone";
    }

    return asker.clientId !== null && this.isOwnedBy(asker.clientId)
      ? "visible"
      : "refused";
  }

  isOwnedBy(clientId: string): boolean {
    return this.snapshot.clientId === clientId;
  }

  wasAddedUnder(sendId: string): boolean {
    return this.snapshot.sendId === sendId;
  }

  isSent(): boolean {
    return this.snapshot.formId !== null;
  }

  isGoneAt(now: Date): boolean {
    return (
      !this.isSent() &&
      now.getTime() - this.snapshot.storedAt.getTime() >=
        UNSENT_ATTACHMENT_LIFETIME_MS
    );
  }

  toSnapshot(): CheckInFormAttachmentSnapshot {
    return { ...this.snapshot };
  }
}
