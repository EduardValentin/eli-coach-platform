import { describe, expect, it } from "vitest";

import {
  addedAttachmentIdsOf,
  EMPTY_LOG_PAGE_LIST,
  hasGonePage,
  holdingSendIn,
  logPageListOf,
  logPageListReducer,
  nextToUpload,
  roomIn,
} from "./log-page-list";

const MIB = 1024 * 1024;

function fileOf(name: string, type = "image/jpeg", size = 1000): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });

  return file;
}

function pick(name: string, type?: string, size?: number) {
  return {
    key: `key-${name}`,
    attachmentId: `id-${name}`,
    file: fileOf(name, type, size),
  };
}

function listWith(...names: string[]) {
  return logPageListReducer(EMPTY_LOG_PAGE_LIST, {
    type: "picked",
    picks: names.map((name) => pick(name)),
  });
}

function uploading(list: ReturnType<typeof listWith>, name: string) {
  return logPageListReducer(list, {
    type: "upload-started",
    key: `key-${name}`,
  });
}

function addedAs(list: ReturnType<typeof listWith>, name: string, id: string) {
  return logPageListReducer(uploading(list, name), {
    type: "upload-settled",
    key: `key-${name}`,
    outcome: {
      status: "added",
      attachment: { id, kind: "image", name, sizeBytes: 900 },
    },
  });
}

function failedAs(list: ReturnType<typeof listWith>, name: string) {
  return logPageListReducer(uploading(list, name), {
    type: "upload-settled",
    key: `key-${name}`,
    outcome: { status: "failed" },
  });
}

function keptFile(name: string, kind: "image" | "pdf" = "image") {
  return { id: `kept-${name}`, kind, name, sizeBytes: 4096 };
}

const statesOf = (list: ReturnType<typeof listWith>) =>
  list.pages.map((page) => page.state);

describe("log page list", () => {
  it("queues picked files as waiting, in the order picked", () => {
    // arrange
    const names = ["a.jpg", "b.jpg", "c.jpg"];

    // act
    const list = listWith(...names);

    // assert
    expect(list.pages.map((page) => page.name)).toEqual(names);
    expect(statesOf(list)).toEqual(["waiting", "waiting", "waiting"]);
    expect(list.events).toEqual([]);
  });

  it("refuses at once a file declared image/heic and one over 10 MiB, and counts neither", () => {
    // arrange
    const picks = [
      pick("a.heic", "image/heic"),
      pick("b.jpg", "image/jpeg", 10 * MIB + 1),
    ];

    // act
    const list = logPageListReducer(EMPTY_LOG_PAGE_LIST, {
      type: "picked",
      picks,
    });

    // assert
    expect(statesOf(list)).toEqual(["refused", "refused"]);
    expect(list.pages.map((page) => page.refusal)).toEqual([
      "wrong-kind",
      "too-large",
    ]);
    expect(roomIn(list)).toBe(10);
    expect(list.events).toEqual([
      { kind: "refused", name: "a.heic", refusal: "wrong-kind" },
      { kind: "refused", name: "b.jpg", refusal: "too-large" },
    ]);
  });

  it("queues a file with no declared type", () => {
    // arrange
    const picks = [pick("scan", "")];

    // act
    const list = logPageListReducer(EMPTY_LOG_PAGE_LIST, {
      type: "picked",
      picks,
    });

    // assert
    expect(statesOf(list)).toEqual(["waiting"]);
  });

  it("with 8 counted, takes the first two of four picked and refuses the last two as too many", () => {
    // arrange
    const eight = listWith(...Array.from({ length: 8 }, (_, i) => `p${i}.jpg`));

    // act
    const list = logPageListReducer(eight, {
      type: "picked",
      picks: ["w", "x", "y", "z"].map((name) => pick(name)),
    });

    // assert
    expect(statesOf(list).slice(8)).toEqual([
      "waiting",
      "waiting",
      "refused",
      "refused",
    ]);
    expect(list.pages.slice(10).map((page) => page.refusal)).toEqual([
      "too-many",
      "too-many",
    ]);
    expect(roomIn(list)).toBe(0);
    expect(list.events.map((event) => event.name)).toEqual(["y", "z"]);
  });

  it("offers the first waiting page to upload, and none while one is uploading", () => {
    // arrange
    const list = listWith("a.jpg", "b.jpg");

    // act
    const offered = nextToUpload(list);
    const whileUploading = nextToUpload(uploading(list, "a.jpg"));

    // assert
    expect(offered?.name).toBe("a.jpg");
    expect(whileUploading).toBeNull();
  });

  it("marks a page added with what the server stored, and reports it", () => {
    // arrange
    const list = listWith("a.jpg");

    // act
    const result = addedAs(list, "a.jpg", "id-1");

    // assert
    expect(result.pages[0]).toMatchObject({
      state: "added",
      attachment: { id: "id-1", kind: "image", name: "a.jpg", sizeBytes: 900 },
    });
    expect(result.events).toEqual([
      { kind: "added", name: "a.jpg", refusal: null },
    ]);
  });

  it("shows a picked file under the cleaned name, then under the name the server stored", () => {
    // arrange
    const list = uploading(listWith("week\u202Egpj.pdf"), "week\u202Egpj.pdf");
    const shownWhileUploading = list.pages[0]?.name;

    // act
    const result = logPageListReducer(list, {
      type: "upload-settled",
      key: "key-week\u202Egpj.pdf",
      outcome: {
        status: "added",
        attachment: {
          id: "id-1",
          kind: "pdf",
          name: "week-3.pdf",
          sizeBytes: 900,
        },
      },
    });

    // assert
    expect(shownWhileUploading).toBe("weekgpj.pdf");
    expect(result.pages[0]?.name).toBe("week-3.pdf");
    expect(result.events).toEqual([
      { kind: "added", name: "week-3.pdf", refusal: null },
    ]);
  });

  it("reports the upload a page starts", () => {
    // arrange
    const list = listWith("a.jpg");

    // act
    const result = uploading(list, "a.jpg");

    // assert
    expect(result.events).toEqual([
      { kind: "uploading", name: "a.jpg", refusal: null },
    ]);
  });

  it("holds the send and keeps the place of a page being removed", () => {
    // arrange
    const list = addedAs(listWith("a.jpg"), "a.jpg", "id-1");

    // act
    const result = logPageListReducer(list, {
      type: "removal-started",
      key: "key-a.jpg",
    });

    // assert
    expect(result.pages[0]?.state).toBe("removing");
    expect(holdingSendIn(result).map((page) => page.name)).toEqual(["a.jpg"]);
    expect(roomIn(result)).toBe(9);
  });

  it("keeps a page whose removal failed as added, says so, and lets the send go", () => {
    // arrange
    const removing = logPageListReducer(
      addedAs(listWith("a.jpg"), "a.jpg", "id-1"),
      { type: "removal-started", key: "key-a.jpg" },
    );

    // act
    const result = logPageListReducer(removing, {
      type: "removal-failed",
      key: "key-a.jpg",
    });

    // assert
    expect(result.pages[0]).toMatchObject({
      state: "added",
      notRemoved: true,
    });
    expect(result.events).toEqual([
      { kind: "not-removed", name: "a.jpg", refusal: null },
    ]);
    expect(holdingSendIn(result)).toEqual([]);
    expect(addedAttachmentIdsOf(result)).toEqual(["id-1"]);
  });

  it("knows whether a gone page is still listed", () => {
    // arrange
    const gone = logPageListReducer(
      addedAs(listWith("a.jpg"), "a.jpg", "id-1"),
      { type: "gone", attachmentIds: ["id-1"] },
    );

    // act
    const answers = [
      hasGonePage(gone),
      hasGonePage(logPageListReducer(gone, { type: "left", key: "key-a.jpg" })),
    ];

    // assert
    expect(answers).toEqual([true, false]);
  });

  it("keeps a failed page with its file for another try, and counts it", () => {
    // arrange
    const list = listWith("a.jpg");

    // act
    const result = failedAs(list, "a.jpg");

    // assert
    expect(result.pages[0]?.state).toBe("failed");
    expect(result.pages[0]?.file?.name).toBe("a.jpg");
    expect(roomIn(result)).toBe(9);
    expect(result.events).toEqual([
      { kind: "failed", name: "a.jpg", refusal: null },
    ]);
  });

  it("puts a retried page back to waiting in the place it had", () => {
    // arrange
    const failed = failedAs(listWith("a.jpg", "b.jpg"), "a.jpg");

    // act
    const result = logPageListReducer(failed, {
      type: "retried",
      key: "key-a.jpg",
    });

    // assert
    expect(result.pages.map((page) => page.name)).toEqual(["a.jpg", "b.jpg"]);
    expect(statesOf(result)).toEqual(["waiting", "waiting"]);
    expect(nextToUpload(result)?.name).toBe("a.jpg");
  });

  it("marks a page the server refused, frees its place, and reports it", () => {
    // arrange
    const list = uploading(listWith("a.jpg"), "a.jpg");

    // act
    const result = logPageListReducer(list, {
      type: "upload-settled",
      key: "key-a.jpg",
      outcome: { status: "refused", refusal: "unreadable" },
    });

    // assert
    expect(result.pages[0]).toMatchObject({
      state: "refused",
      refusal: "unreadable",
    });
    expect(roomIn(result)).toBe(10);
    expect(result.events).toEqual([
      { kind: "refused", name: "a.jpg", refusal: "unreadable" },
    ]);
  });

  it("drops a page that left, in any state", () => {
    // arrange
    const list = addedAs(listWith("a.jpg", "b.jpg", "c.jpg"), "a.jpg", "id-1");
    const withFailed = failedAs(list, "b.jpg");

    // act
    const result = ["a.jpg", "b.jpg", "c.jpg"].reduce(
      (current, name) =>
        logPageListReducer(current, { type: "left", key: `key-${name}` }),
      withFailed,
    );

    // assert
    expect(result.pages).toEqual([]);
  });

  it("ignores an upload that settles for a page that already left", () => {
    // arrange
    const list = uploading(listWith("a.jpg"), "a.jpg");
    const left = logPageListReducer(list, { type: "left", key: "key-a.jpg" });

    // act
    const result = logPageListReducer(left, {
      type: "upload-settled",
      key: "key-a.jpg",
      outcome: { status: "failed" },
    });

    // assert
    expect(result).toBe(left);
  });

  it("marks the pages whose files are gone and no longer counts or sends them", () => {
    // arrange
    const list = addedAs(
      addedAs(listWith("a.jpg", "b.jpg"), "a.jpg", "id-1"),
      "b.jpg",
      "id-2",
    );

    // act
    const result = logPageListReducer(list, {
      type: "gone",
      attachmentIds: ["id-1"],
    });

    // assert
    expect(statesOf(result)).toEqual(["gone", "added"]);
    expect(addedAttachmentIdsOf(result)).toEqual(["id-2"]);
    expect(roomIn(result)).toBe(9);
  });

  it("lists what holds the send in list order: uploading, waiting and failed", () => {
    // arrange
    const list = listWith("a.jpg", "b.jpg", "c.jpg", "d.jpg");
    const withAdded = addedAs(list, "a.jpg", "id-1");
    const withFailed = failedAs(withAdded, "c.jpg");
    const current = uploading(withFailed, "b.jpg");

    // act
    const notUp = holdingSendIn(current);

    // assert
    expect(notUp.map((page) => page.name)).toEqual(["b.jpg", "c.jpg", "d.jpg"]);
  });

  it("lists her kept files as added pages in her order, under their ids, with nothing to report", () => {
    // arrange
    const kept = [keptFile("a.jpg"), keptFile("log.pdf", "pdf")];

    // act
    const list = logPageListOf(kept);

    // assert
    expect(list.pages).toEqual([
      {
        key: "kept-a.jpg",
        attachmentId: "kept-a.jpg",
        file: null,
        name: "a.jpg",
        state: "added",
        refusal: null,
        attachment: kept[0],
        notRemoved: false,
      },
      {
        key: "kept-log.pdf",
        attachmentId: "kept-log.pdf",
        file: null,
        name: "log.pdf",
        state: "added",
        refusal: null,
        attachment: kept[1],
        notRemoved: false,
      },
    ]);
    expect(list.events).toEqual([]);
    expect(addedAttachmentIdsOf(list)).toEqual(["kept-a.jpg", "kept-log.pdf"]);
  });

  it("counts ten kept files, so another pick is refused as too many", () => {
    // arrange
    const list = logPageListOf(
      Array.from({ length: 10 }, (_, index) => keptFile(`page-${index}.jpg`)),
    );

    // act
    const result = logPageListReducer(list, {
      type: "picked",
      picks: [pick("more.jpg")],
    });

    // assert
    expect(roomIn(list)).toBe(0);
    expect(result.pages.at(-1)).toMatchObject({
      state: "refused",
      refusal: "too-many",
    });
    expect(nextToUpload(result)).toBeNull();
  });

  it("removes a kept page as an uploaded one, and keeps it added with a problem when the removal fails", () => {
    // arrange
    const list = logPageListOf([keptFile("a.jpg")]);

    // act
    const removing = logPageListReducer(list, {
      type: "removal-started",
      key: "kept-a.jpg",
    });
    const failed = logPageListReducer(removing, {
      type: "removal-failed",
      key: "kept-a.jpg",
    });

    // assert
    expect(statesOf(removing)).toEqual(["removing"]);
    expect(holdingSendIn(removing).map((page) => page.name)).toEqual(["a.jpg"]);
    expect(failed.pages[0]).toMatchObject({ state: "added", notRemoved: true });
    expect(failed.events).toEqual([
      { kind: "not-removed", name: "a.jpg", refusal: null },
    ]);
  });
});
