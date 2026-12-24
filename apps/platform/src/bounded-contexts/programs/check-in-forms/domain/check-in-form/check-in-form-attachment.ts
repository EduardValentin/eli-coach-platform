import { UNFINISHED_FORM_LIFETIME_MS } from "./unfinished-check-in-form";

export const ACCEPTED_ATTACHMENT_TYPES: readonly string[] = [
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
const UNRECORDED_FILE_MARGIN_MS = 60 * 60 * 1000;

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

export type AddedAttachment = {
  id: string;
  kind: AttachmentKind;
  name: string;
  sizeBytes: number;
};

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
  /** When the unfinished form of her client and send identity last changed; null when there is none. */
  unfinishedFormChangedAt: Date | null;
};

export class CheckInFormAttachment {
  private constructor(
    private readonly snapshot: CheckInFormAttachmentSnapshot,
  ) {}

  /** Adding a file is a change of her unfinished form, noted in the same unit of work. */
  static added(
    adding: Omit<
      CheckInFormAttachmentSnapshot,
      "formId" | "position" | "unfinishedFormChangedAt"
    >,
  ): CheckInFormAttachment {
    return new CheckInFormAttachment({
      ...adding,
      formId: null,
      position: null,
      unfinishedFormChangedAt: adding.storedAt,
    });
  }

  static reconstitute(
    snapshot: CheckInFormAttachmentSnapshot,
  ): CheckInFormAttachment {
    return new CheckInFormAttachment(snapshot);
  }

  static expiryCutoffAt(now: Date): Date {
    return new Date(now.getTime() - UNSENT_ATTACHMENT_LIFETIME_MS);
  }

  /** A file no record names is never going to get one once it is older than this. */
  static unrecordedFileCutoffAt(now: Date): Date {
    return new Date(
      now.getTime() - UNSENT_ATTACHMENT_LIFETIME_MS - UNRECORDED_FILE_MARGIN_MS,
    );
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

  /** Her coach sees only what she sent, never a file still on an unsent form. */
  standingForCoach(now: Date): "visible" | "gone" | "refused" {
    if (this.isGoneAt(now)) {
      return "gone";
    }

    return this.isSent() ? "visible" : "refused";
  }

  /** What adding it again under its own id is: her same file, a sent form, another client's file, or nothing she can reach. */
  addedAgainBy(adder: {
    clientId: string;
    sendId: string;
    now: Date;
  }): "added" | "sent" | "refused" | "unavailable" {
    if (this.isGoneAt(adder.now)) {
      return "unavailable";
    }
    if (!this.isOwnedBy(adder.clientId)) {
      return "refused";
    }
    if (!this.wasAddedUnder(adder.sendId)) {
      return "unavailable";
    }

    return this.isSent() ? "sent" : "added";
  }

  asAdded(): AddedAttachment {
    const { id, kind, fileName, sizeBytes } = this.snapshot;

    return { id, kind, name: fileName, sizeBytes };
  }

  isStoredAt(reference: AttachmentReference): boolean {
    return this.snapshot.reference.storageKey === reference.storageKey;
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

  isKeptWithUnfinishedForm(): boolean {
    return this.snapshot.unfinishedFormChangedAt !== null;
  }

  isGoneAt(now: Date): boolean {
    if (this.isSent()) {
      return false;
    }
    const { unfinishedFormChangedAt, storedAt } = this.snapshot;

    return unfinishedFormChangedAt === null
      ? now.getTime() - storedAt.getTime() >= UNSENT_ATTACHMENT_LIFETIME_MS
      : now.getTime() - unfinishedFormChangedAt.getTime() >=
          UNFINISHED_FORM_LIFETIME_MS;
  }

  toSnapshot(): CheckInFormAttachmentSnapshot {
    return { ...this.snapshot };
  }
}
