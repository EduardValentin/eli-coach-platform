import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryClientMediaStoreAdapter } from "./in-memory-client-media-store-adapter.server";

function progressPhotoStorageKey(owner: typeof OWNER): string {
  return `${owner.clientId}/${owner.entryId}/${owner.photoId}.bin`;
}

const OWNER = { clientId: "client-1", entryId: "entry-1", photoId: "photo-1" };
const PHOTO = new Uint8Array([1, 2, 3, 4]);

describe("InMemoryClientMediaStoreAdapter", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens the bytes it stored under a reference derived from the owner", async () => {
    // arrange
    const inMemoryClientMediaStoreAdapter = new InMemoryClientMediaStoreAdapter(
      progressPhotoStorageKey,
    );

    // act
    const reference = await inMemoryClientMediaStoreAdapter.store(OWNER, PHOTO);
    const opened = await inMemoryClientMediaStoreAdapter.open(reference);

    // assert
    expect(reference).toEqual({
      storageKey: "client-1/entry-1/photo-1.bin",
      keyId: "memory",
    });
    expect(opened).toEqual(PHOTO);
  });

  it("opens nothing for a reference it never stored", async () => {
    // arrange
    const inMemoryClientMediaStoreAdapter = new InMemoryClientMediaStoreAdapter(
      progressPhotoStorageKey,
    );

    // act
    const opened = await inMemoryClientMediaStoreAdapter.open({
      storageKey: "client-1/entry-1/unknown.bin",
      keyId: "memory",
    });

    // assert
    expect(opened).toBeNull();
  });

  it("refuses to store a second photo for the same owner", async () => {
    // arrange
    const inMemoryClientMediaStoreAdapter = new InMemoryClientMediaStoreAdapter(
      progressPhotoStorageKey,
    );
    const reference = await inMemoryClientMediaStoreAdapter.store(OWNER, PHOTO);

    // act
    const storeAgain = inMemoryClientMediaStoreAdapter.store(
      OWNER,
      new Uint8Array([9]),
    );

    // assert
    await expect(storeAgain).rejects.toThrow(
      "A client media file is already stored under this key.",
    );
    expect(await inMemoryClientMediaStoreAdapter.open(reference)).toEqual(
      PHOTO,
    );
  });

  it("deletes a stored photo and deletes again without failing", async () => {
    // arrange
    const inMemoryClientMediaStoreAdapter = new InMemoryClientMediaStoreAdapter(
      progressPhotoStorageKey,
    );
    const reference = await inMemoryClientMediaStoreAdapter.store(OWNER, PHOTO);

    // act
    await inMemoryClientMediaStoreAdapter.delete(reference);
    await inMemoryClientMediaStoreAdapter.delete(reference);

    // assert
    expect(await inMemoryClientMediaStoreAdapter.open(reference)).toBeNull();
  });

  it("tells whether a stored file is still there", async () => {
    // arrange
    const inMemoryClientMediaStoreAdapter = new InMemoryClientMediaStoreAdapter(
      progressPhotoStorageKey,
    );
    const reference = await inMemoryClientMediaStoreAdapter.store(OWNER, PHOTO);
    const kept = await inMemoryClientMediaStoreAdapter.exists(reference);

    // act
    await inMemoryClientMediaStoreAdapter.delete(reference);
    const deleted = await inMemoryClientMediaStoreAdapter.exists(reference);

    // assert
    expect([kept, deleted]).toEqual([true, false]);
  });

  it("lists the files of one folder kind stored before the moment, and nothing else", async () => {
    // arrange
    vi.useFakeTimers({ toFake: ["Date"] });
    const inMemoryClientMediaStoreAdapter = new InMemoryClientMediaStoreAdapter(
      (owner: { clientId: string; folder: string; id: string }) =>
        `${owner.clientId}/${owner.folder}/${owner.id}.bin`,
    );
    vi.setSystemTime(new Date("2026-12-10T11:00:00.000Z"));
    for (const owner of [
      { clientId: "client-1", folder: "check-in-forms", id: "old" },
      { clientId: "client-1", folder: "avatar", id: "old" },
    ]) {
      await inMemoryClientMediaStoreAdapter.store(owner, PHOTO);
    }
    vi.setSystemTime(new Date("2026-12-10T13:00:00.000Z"));
    await inMemoryClientMediaStoreAdapter.store(
      { clientId: "client-1", folder: "check-in-forms", id: "new" },
      PHOTO,
    );

    // act
    const listed = await inMemoryClientMediaStoreAdapter.listStoredBefore({
      folder: "check-in-forms",
      moment: new Date("2026-12-10T12:00:00.000Z"),
    });

    // assert
    expect(listed).toEqual([
      { storageKey: "client-1/check-in-forms/old.bin", keyId: "memory" },
    ]);
  });
});
