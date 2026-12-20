import {
  type AttachmentKind,
  type AttachmentRefusal,
  CheckInFormAttachment,
  MAX_ATTACHMENTS_PER_FORM,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";

type LogPageState =
  "waiting" | "uploading" | "added" | "failed" | "refused" | "gone";

type AddedLogPage = { id: string; kind: AttachmentKind; sizeBytes: number };

type Pick = { key: string; attachmentId: string; file: File };

export type LogPage = {
  key: string;
  /** Made by her browser when she picked the file, and kept for every try. */
  attachmentId: string;
  file: File;
  name: string;
  state: LogPageState;
  refusal: AttachmentRefusal | null;
  attachment: AddedLogPage | null;
};

export type LogPageEvent = {
  kind: "added" | "failed" | "refused";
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
  | { type: "left"; key: string }
  | { type: "gone"; attachmentIds: readonly string[] };

const COUNTED_STATES: readonly LogPageState[] = [
  "waiting",
  "uploading",
  "added",
  "failed",
];
const NOT_UP_STATES: readonly LogPageState[] = [
  "uploading",
  "waiting",
  "failed",
];

export const EMPTY_LOG_PAGE_LIST: LogPageList = { pages: [], events: [] };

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

export function notUpIn(list: LogPageList): LogPage[] {
  return list.pages.filter((page) => NOT_UP_STATES.includes(page.state));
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
    name: next.file.name,
    state: refusal ? "refused" : "waiting",
    refusal,
    attachment: null,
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
    return withState(list, key, {
      change: { state: "added", attachment: outcome.attachment },
      events: [{ kind: "added", name: page.name, refusal: null }],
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
  move: { key: string; from: LogPageState; to: LogPageState },
): LogPageList {
  const page = list.pages.find((candidate) => candidate.key === move.key);

  return page?.state === move.from
    ? withState(list, move.key, { change: { state: move.to }, events: [] })
    : list;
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
        to: "uploading",
      });
    case "upload-settled":
      return settled(list, action.key, action.outcome);
    case "retried":
      return movedFrom(list, {
        key: action.key,
        from: "failed",
        to: "waiting",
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
