import { describe, expect, it } from "vitest";

import { CheckInFormAttachment } from "./check-in-form-attachment";

const CLIENT_ID = "client-1";
const OTHER_CLIENT_ID = "client-2";
const SEND_ID = "send-1";
const OTHER_SEND_ID = "send-2";
const FORM_ID = "form-1";
const STORED_AT = new Date("2026-12-07T10:00:00.000Z");
const TEN_MIB = 10 * 1024 * 1024;

function added(): CheckInFormAttachment {
  return CheckInFormAttachment.added({
    id: "attachment-1",
    clientId: CLIENT_ID,
    sendId: SEND_ID,
    kind: "pdf",
    fileName: "page.pdf",
    sizeBytes: 1200,
    storedAt: STORED_AT,
    reference: { storageKey: "key-1", keyId: "key-id-1" },
  });
}

function keptWith(unfinishedFormChangedAt: Date | null): CheckInFormAttachment {
  return CheckInFormAttachment.reconstitute({
    ...added().toSnapshot(),
    unfinishedFormChangedAt,
  });
}

function orphaned(): CheckInFormAttachment {
  return keptWith(null);
}

describe("CheckInFormAttachment", () => {
  it("is added unsent, with no form and no place in one", () => {
    // arrange
    const attachment = added();

    // act
    const snapshot = attachment.toSnapshot();

    // assert
    expect(snapshot).toMatchObject({ formId: null, position: null });
    expect(attachment.isSent()).toBe(false);
  });

  it("belongs to its client and to the send identity it was added under", () => {
    // arrange
    const attachment = added();

    // act
    const answers = [
      attachment.isOwnedBy(CLIENT_ID),
      attachment.isOwnedBy(OTHER_CLIENT_ID),
      attachment.wasAddedUnder(SEND_ID),
      attachment.wasAddedUnder(OTHER_SEND_ID),
    ];

    // assert
    expect(answers).toEqual([true, false, true, false]);
  });

  it("notes its unfinished form changed when it was stored", () => {
    // arrange
    const attachment = added();

    // act
    const snapshot = attachment.toSnapshot();

    // assert
    expect(snapshot.unfinishedFormChangedAt).toEqual(STORED_AT);
  });

  it("with no unfinished form, is still there one second before 24 hours and gone at 24 hours", () => {
    // arrange
    const attachment = orphaned();

    // act
    const answers = [
      attachment.isGoneAt(new Date("2026-12-08T09:59:59.000Z")),
      attachment.isGoneAt(new Date("2026-12-08T10:00:00.000Z")),
    ];

    // assert
    expect(answers).toEqual([false, true]);
  });

  it("lives as long as its unfinished form: kept past 24 hours, gone 30 days after the form's last change", () => {
    // arrange
    const now = new Date(STORED_AT.getTime() + 25 * 60 * 60 * 1000);
    const changedTwoHoursAgo = keptWith(
      new Date(now.getTime() - 2 * 60 * 60 * 1000),
    );
    const changedThirtyDaysAgo = keptWith(
      new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
    );

    // act
    const answers = [
      changedTwoHoursAgo.isGoneAt(now),
      changedThirtyDaysAgo.isGoneAt(now),
      orphaned().isGoneAt(now),
    ];

    // assert
    expect(answers).toEqual([false, true, true]);
  });

  it("stands visible to her, refused to anyone else, and gone to everyone after 24 hours", () => {
    // arrange
    const attachment = orphaned();
    const owner = attachment.toSnapshot().clientId;
    const during = new Date("2026-12-08T09:59:59.000Z");
    const after = new Date("2026-12-08T10:00:00.000Z");

    // act
    const standings = [
      attachment.standingFor({ clientId: owner, now: during }),
      attachment.standingFor({ clientId: "someone-else", now: during }),
      attachment.standingFor({ clientId: null, now: during }),
      attachment.standingFor({ clientId: owner, now: after }),
      attachment.standingFor({ clientId: null, now: after }),
    ];

    // assert
    expect(standings).toEqual([
      "visible",
      "refused",
      "refused",
      "gone",
      "gone",
    ]);
  });

  it("stands visible to the coach once sent, refused while unsent, and gone when an unsent one expired", () => {
    // arrange
    const unsent = orphaned();
    const sent = CheckInFormAttachment.reconstitute({
      ...added().toSnapshot(),
      formId: FORM_ID,
      position: 0,
    });
    const during = new Date("2026-12-08T09:59:59.000Z");
    const after = new Date("2026-12-08T10:00:00.000Z");
    const yearsLater = new Date("2030-01-01T00:00:00.000Z");

    // act
    const standings = [
      sent.standingForCoach(during),
      sent.standingForCoach(yearsLater),
      unsent.standingForCoach(during),
      unsent.standingForCoach(after),
    ];

    // assert
    expect(standings).toEqual(["visible", "visible", "refused", "gone"]);
  });

  it("is never gone once a form carries it", () => {
    // arrange
    const sent = CheckInFormAttachment.reconstitute({
      ...added().toSnapshot(),
      formId: FORM_ID,
      position: 0,
    });

    // act
    const gone = sent.isGoneAt(new Date("2030-01-01T00:00:00.000Z"));

    // assert
    expect(sent.isSent()).toBe(true);
    expect(gone).toBe(false);
  });

  it("is the same file when she adds it again under its own id and send identity, refused to another client, and nothing she can reach otherwise", () => {
    // arrange
    const attachment = orphaned();
    const sent = CheckInFormAttachment.reconstitute({
      ...attachment.toSnapshot(),
      formId: FORM_ID,
      position: 0,
    });
    const during = new Date("2026-12-08T09:59:59.000Z");
    const after = new Date("2026-12-08T10:00:00.000Z");
    const again = { clientId: CLIENT_ID, sendId: SEND_ID, now: during };

    // act
    const answers = [
      attachment.addedAgainBy(again),
      sent.addedAgainBy({ ...again, now: after }),
      attachment.addedAgainBy({ ...again, clientId: OTHER_CLIENT_ID }),
      attachment.addedAgainBy({ ...again, sendId: OTHER_SEND_ID }),
      attachment.addedAgainBy({ ...again, now: after }),
    ];

    // assert
    expect(answers).toEqual([
      "added",
      "sent",
      "refused",
      "unavailable",
      "unavailable",
    ]);
  });

  it("shows itself as added with its id, kind, cleaned name and size", () => {
    // arrange
    const attachment = added();

    // act
    const shown = attachment.asAdded();

    // assert
    expect(shown).toEqual({
      id: "attachment-1",
      kind: "pdf",
      name: "page.pdf",
      sizeBytes: 1200,
    });
  });

  it("is stored at its own reference only", () => {
    // arrange
    const attachment = added();

    // act
    const answers = [
      attachment.isStoredAt({ storageKey: "key-1", keyId: "other-key-id" }),
      attachment.isStoredAt({ storageKey: "key-2", keyId: "key-id-1" }),
    ];

    // assert
    expect(answers).toEqual([true, false]);
  });

  it("leaves a file no record names alone until 25 hours after it was stored", () => {
    // arrange
    const now = new Date("2026-12-08T11:00:00.000Z");

    // act
    const cutoff = CheckInFormAttachment.unrecordedFileCutoffAt(now);

    // assert
    expect(cutoff).toEqual(new Date("2026-12-07T10:00:00.000Z"));
  });

  describe("declaredRefusalOf", () => {
    it.each(["image/jpeg", "image/png", "image/webp", "application/pdf"])(
      "accepts a %s of exactly 10 MiB",
      (type) => {
        // arrange
        const file = { type, size: TEN_MIB };

        // act
        const refusal = CheckInFormAttachment.declaredRefusalOf(file);

        // assert
        expect(refusal).toBeNull();
      },
    );

    it("refuses one byte over 10 MiB as too large", () => {
      // arrange
      const file = { type: "application/pdf", size: TEN_MIB + 1 };

      // act
      const refusal = CheckInFormAttachment.declaredRefusalOf(file);

      // assert
      expect(refusal).toBe("too-large");
    });

    it.each(["image/heic", "application/msword", "text/plain"])(
      "refuses a declared %s as the wrong kind",
      (type) => {
        // arrange
        const file = { type, size: 1 };

        // act
        const refusal = CheckInFormAttachment.declaredRefusalOf(file);

        // assert
        expect(refusal).toBe("wrong-kind");
      },
    );

    it("leaves a file with no declared type to the server", () => {
      // arrange
      const file = { type: "", size: 1 };

      // act
      const refusal = CheckInFormAttachment.declaredRefusalOf(file);

      // assert
      expect(refusal).toBeNull();
    });
  });

  describe("fileNameOf", () => {
    it.each([
      ["C:\\Users\\ana\\page 1.jpg", "page 1.jpg"],
      ["../../etc/passwd", "passwd"],
      ["săptămâna 3.pdf", "săptămâna 3.pdf"],
      ["a\u0000b\r\n.pdf", "ab.pdf"],
      ["   ", "file"],
      ["a\u0085b.pdf", "ab.pdf"],
      ["page\u202Efdp.exe", "pagefdp.exe"],
      ["a\u2028b.pdf", "ab.pdf"],
      ["a".repeat(254) + "😀b", "a".repeat(254) + "😀"],
      ["a".repeat(254) + " b", "a".repeat(254)],
    ])("keeps %j as %j", (given, kept) => {
      // arrange
      const name = given;

      // act
      const fileName = CheckInFormAttachment.fileNameOf(name);

      // assert
      expect(fileName).toBe(kept);
    });

    it("cuts a 300-character name to its first 255 characters", () => {
      // arrange
      const name = "a".repeat(300);

      // act
      const fileName = CheckInFormAttachment.fileNameOf(name);

      // assert
      expect(fileName).toBe("a".repeat(255));
    });
  });

  describe("listedProblemOf", () => {
    it("finds no problem in an empty list and in a list of sendable files", () => {
      // arrange
      const empty = { listed: [], sendable: [] };
      const sendable = { listed: ["b", "a"], sendable: ["a", "b"] };

      // act
      const problems = [
        CheckInFormAttachment.listedProblemOf(empty),
        CheckInFormAttachment.listedProblemOf(sendable),
      ];

      // assert
      expect(problems).toEqual([null, null]);
    });

    it("names 11 listed files as too many, before anything else", () => {
      // arrange
      const eleven = Array.from({ length: 11 }, (_, index) => `id-${index}`);

      // act
      const problem = CheckInFormAttachment.listedProblemOf({
        listed: eleven,
        sendable: [],
      });

      // assert
      expect(problem).toEqual({ reason: "too-many" });
    });

    it("names a file listed twice as repeated", () => {
      // arrange
      const listing = { listed: ["a", "a"], sendable: ["a"] };

      // act
      const problem = CheckInFormAttachment.listedProblemOf(listing);

      // assert
      expect(problem).toEqual({ reason: "repeated" });
    });

    it("names the files that cannot be sent, in listed order", () => {
      // arrange
      const listing = { listed: ["c", "a", "b"], sendable: ["a"] };

      // act
      const problem = CheckInFormAttachment.listedProblemOf(listing);

      // assert
      expect(problem).toEqual({ reason: "gone", attachmentIds: ["c", "b"] });
    });
  });
});
