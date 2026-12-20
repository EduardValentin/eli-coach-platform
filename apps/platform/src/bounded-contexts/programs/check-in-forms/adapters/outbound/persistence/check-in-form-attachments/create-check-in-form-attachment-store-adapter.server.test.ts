import { afterEach, describe, expect, it, vi } from "vitest";

import {
  checkInFormAttachmentStorageKey,
  createCheckInFormAttachmentStoreAdapter,
} from "./create-check-in-form-attachment-store-adapter.server";

const CLIENT_ID = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
const ATTACHMENT_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

describe("the check-in form attachment store", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps an attachment under the client's check-in-forms folder", () => {
    // arrange
    const owner = { clientId: CLIENT_ID, attachmentId: ATTACHMENT_ID };

    // act
    const storageKey = checkInFormAttachmentStorageKey(owner);

    // assert
    expect(storageKey).toBe(`${CLIENT_ID}/check-in-forms/${ATTACHMENT_ID}.bin`);
  });

  it.each(["../x", "a/b", ""])("refuses %j as a segment", (segment) => {
    // arrange
    const owners = [
      { clientId: segment, attachmentId: ATTACHMENT_ID },
      { clientId: CLIENT_ID, attachmentId: segment },
    ];

    // act
    const keying = owners.map(
      (owner) => () => checkInFormAttachmentStorageKey(owner),
    );

    // assert
    for (const key of keying) {
      expect(key).toThrow("Invalid check-in form attachment owner.");
    }
  });

  it("opens what it stored under the attachment's key", async () => {
    // arrange
    const checkInFormAttachmentStorePort =
      createCheckInFormAttachmentStoreAdapter({
        CLIENT_MEDIA_PROVIDER: "memory",
      });
    const bytes = new Uint8Array([1, 2, 3]);

    // act
    const reference = await checkInFormAttachmentStorePort.store(
      { clientId: CLIENT_ID, attachmentId: ATTACHMENT_ID },
      bytes,
    );

    // assert
    expect(reference.storageKey).toBe(
      `${CLIENT_ID}/check-in-forms/${ATTACHMENT_ID}.bin`,
    );
    expect(await checkInFormAttachmentStorePort.open(reference)).toEqual(bytes);
  });

  it("tells whether an attachment's file is still there", async () => {
    // arrange
    const checkInFormAttachmentStorePort =
      createCheckInFormAttachmentStoreAdapter({
        CLIENT_MEDIA_PROVIDER: "memory",
      });
    const reference = await checkInFormAttachmentStorePort.store(
      { clientId: CLIENT_ID, attachmentId: ATTACHMENT_ID },
      new Uint8Array([1]),
    );
    const kept = await checkInFormAttachmentStorePort.exists(reference);

    // act
    await checkInFormAttachmentStorePort.delete(reference);
    const deleted = await checkInFormAttachmentStorePort.exists(reference);

    // assert
    expect([kept, deleted]).toEqual([true, false]);
  });

  it("lists the attachment files stored before the moment by attachment id", async () => {
    // arrange
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T11:00:00.000Z"));
    const checkInFormAttachmentStorePort =
      createCheckInFormAttachmentStoreAdapter({
        CLIENT_MEDIA_PROVIDER: "memory",
      });
    const reference = await checkInFormAttachmentStorePort.store(
      { clientId: CLIENT_ID, attachmentId: ATTACHMENT_ID },
      new Uint8Array([1]),
    );

    // act
    const listed = await checkInFormAttachmentStorePort.listStoredBefore(
      new Date("2026-12-10T12:00:00.000Z"),
    );

    // assert
    expect(listed).toEqual([{ attachmentId: ATTACHMENT_ID, reference }]);
  });
});
