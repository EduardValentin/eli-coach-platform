import {
  type AttachmentKind,
  type AttachmentRefusal,
  CheckInFormAttachment,
  MAX_ATTACHMENTS_PER_FORM,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
import type { KeptFileView } from "~/bounded-contexts/programs/check-in-forms/public/unfinished-check-in-form";

type LogPageState =
  | "waiting"
  | "uploading"
  | "added"
  | "removing"
  | "failed"
  | "refused"
  | "gone";

type AddedLogPage = {
  id: string;
  kind: AttachmentKind;
  name: string;
  sizeBytes: number;
};

type Pick = { key: string; attachmentId: string; file: File };

export type LogPage = {
  key: string;
  /** Made by her browser when she picked the file, and kept for every try. */
  attachmentId: string;
  /** Null for a file kept from an earlier visit. */
  file: File | null;
  name: string;
  state: LogPageState;
  refusal: AttachmentRefusal | null;
  attachment: AddedLogPage | null;
  /** Her last try to remove it failed, so it stays added. */
  notRemoved: boolean;
};

export type LogPageEvent = {
  kind: "uploading" | "added" | "failed" | "refused" | "not-removed";
  name: string;
  refusal: AttachmentRefusal | null;
};

export type LogPageList = {
  pages: readonly LogPage[];
  events: readonly LogPageEvent[];
};

export type LogPageUploadOutcome =
  | { status: "added"; attachment: AddedLogPage }
  | { status: "refused"; refusal: AttachmentRefusal }
  | { status: "failed" };

type LogPageAction =
  | { type: "picked"; picks: readonly Pick[] }
  | { type: "upload-started"; key: string }
  | { type: "upload-settled"; key: string; outcome: LogPageUploadOutcome }
  | { type: "retried"; key: string }
  | { type: "removal-started"; key: string }
  | { type: "removal-failed"; key: string }
  | { type: "left"; key: string }
  | { type: "gone"; attachmentIds: readonly string[] };

const COUNTED_STATES: readonly LogPageState[] = [
  "waiting",
  "uploading",
  "added",
  "removing",
  "failed",
];
const SEND_HOLDING_STATES: readonly LogPageState[] = [
  "uploading",
  "waiting",
  "failed",
  "removing",
];

/** An upload on its way or one whose answer failed may still have been stored. */
const MAYBE_STORED_STATES: readonly LogPageState[] = ["uploading", "failed"];

export const EMPTY_LOG_PAGE_LIST: LogPageList = { pages: [], events: [] };

export function logPageListOf(kept: readonly KeptFileView[]): LogPageList {
  return {
    pages: kept.map((attachment) => ({
      key: attachment.id,
      attachmentId: attachment.id,
      file: null,
      name: attachment.name,
      state: "added",
      refusal: null,
      attachment,
      notRemoved: false,
    })),
    events: [],
  };
}

export function roomIn(list: LogPageList): number {
  return (
    MAX_ATTACHMENTS_PER_FORM -
    list.pages.filter((page) => COUNTED_STATES.includes(page.state)).length
  );
}

export function nextToUpload(list: LogPageList): LogPage | null {
  if (list.pages.some((page) => page.state === "uploading")) {
    return null;
  }

  return list.pages.find((page) => page.state === "waiting") ?? null;
}

/** Pages a send waits for: files not up yet and files being removed. */
export function holdingSendIn(list: LogPageList): LogPage[] {
  return list.pages.filter((page) => SEND_HOLDING_STATES.includes(page.state));
}

export function mayBeStored(page: LogPage): boolean {
  return MAYBE_STORED_STATES.includes(page.state);
}

export function hasGonePage(list: LogPageList): boolean {
  return list.pages.some((page) => page.state === "gone");
}

export function addedAttachmentIdsOf(list: LogPageList): string[] {
  return list.pages.flatMap((page) =>
    page.state === "added" && page.attachment ? [page.attachment.id] : [],
  );
}

function withState(
  list: LogPageList,
  key: string,
  update: { change: Partial<LogPage>; events: readonly LogPageEvent[] },
): LogPageList {
  return {
    pages: list.pages.map((page) =>
      page.key === key ? { ...page, ...update.change } : page,
    ),
    events: update.events,
  };
}

function pageFor(next: Pick, room: number): LogPage {
  const refusal =
    CheckInFormAttachment.declaredRefusalOf(next.file) ??
    (room > 0 ? null : "too-many");

  return {
    key: next.key,
    attachmentId: next.attachmentId,
    file: next.file,
    name: CheckInFormAttachment.fileNameOf(next.file.name),
    state: refusal ? "refused" : "waiting",
    refusal,
    attachment: null,
    notRemoved: false,
  };
}

function picked(list: LogPageList, picks: readonly Pick[]): LogPageList {
  const added: LogPage[] = [];
  let room = roomIn(list);
  for (const next of picks) {
    const page = pageFor(next, room);
    room -= page.state === "waiting" ? 1 : 0;
    added.push(page);
  }

  return {
    pages: [...list.pages, ...added],
    events: added
      .filter((page) => page.state === "refused")
      .map((page) => ({
        kind: "refused",
        name: page.name,
        refusal: page.refusal,
      })),
  };
}

function settled(
  list: LogPageList,
  key: string,
  outcome: LogPageUploadOutcome,
): LogPageList {
  const page = list.pages.find((candidate) => candidate.key === key);
  if (page?.state !== "uploading") {
    return list;
  }
  if (outcome.status === "added") {
    const { name } = outcome.attachment;

    return withState(list, key, {
      change: { state: "added", attachment: outcome.attachment, name },
      events: [{ kind: "added", name, refusal: null }],
    });
  }
  if (outcome.status === "refused") {
    return withState(list, key, {
      change: { state: "refused", refusal: outcome.refusal },
      events: [{ kind: "refused", name: page.name, refusal: outcome.refusal }],
    });
  }

  return withState(list, key, {
    change: { state: "failed" },
    events: [{ kind: "failed", name: page.name, refusal: null }],
  });
}

function movedFrom(
  list: LogPageList,
  move: {
    key: string;
    from: LogPageState;
    to: Partial<LogPage> & { state: LogPageState };
    told?: LogPageEvent["kind"];
  },
): LogPageList {
  const page = list.pages.find((candidate) => candidate.key === move.key);
  if (page?.state !== move.from) {
    return list;
  }

  return withState(list, move.key, {
    change: move.to,
    events: move.told
      ? [{ kind: move.told, name: page.name, refusal: null }]
      : [],
  });
}

export function logPageListReducer(
  list: LogPageList,
  action: LogPageAction,
): LogPageList {
  switch (action.type) {
    case "picked":
      return picked(list, action.picks);
    case "upload-started":
      return movedFrom(list, {
        key: action.key,
        from: "waiting",
        to: { state: "uploading" },
        told: "uploading",
      });
    case "upload-settled":
      return settled(list, action.key, action.outcome);
    case "retried":
      return movedFrom(list, {
        key: action.key,
        from: "failed",
        to: { state: "waiting" },
      });
    case "removal-started":
      return movedFrom(list, {
        key: action.key,
        from: "added",
        to: { state: "removing", notRemoved: false },
      });
    case "removal-failed":
      return movedFrom(list, {
        key: action.key,
        from: "removing",
        to: { state: "added", notRemoved: true },
        told: "not-removed",
      });
    case "left":
      return {
        pages: list.pages.filter((page) => page.key !== action.key),
        events: [],
      };
    case "gone":
      return {
        pages: list.pages.map((page) =>
          page.attachment && action.attachmentIds.includes(page.attachment.id)
            ? { ...page, state: "gone" }
            : page,
        ),
        events: [],
      };
  }
}
