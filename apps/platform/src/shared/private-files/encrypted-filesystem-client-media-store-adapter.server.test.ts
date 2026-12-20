import { randomBytes } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { EncryptedFilesystemClientMediaStoreAdapter } from "~/shared/private-files/encrypted-filesystem-client-media-store-adapter.server";

const KEY_ID = "unit-1";

function progressPhotoStorageKey(owner: typeof OWNER): string {
  return `${owner.clientId}/${owner.entryId}/${owner.photoId}.bin`;
}

function clientAvatarStorageKey(owner: {
  clientId: string;
  avatarId: string;
}): string {
  return `${owner.clientId}/avatar/${owner.avatarId}.bin`;
}

const OWNER = { clientId: "client-1", entryId: "entry-1", photoId: "photo-1" };
const PHOTO = new TextEncoder().encode("rendered progress photo bytes");
const IV_BYTES = 12;
const TAG_BYTES = 16;
const REFERENCES_LEAVING_THE_ROOT = [
  "../outside.bin",
  "client-1/../../outside.bin",
  "/etc/passwd",
  "",
];

describe("EncryptedFilesystemClientMediaStoreAdapter", () => {
  let workspace: string;
  let root: string;
  let encryptedFilesystemClientMediaStoreAdapter: EncryptedFilesystemClientMediaStoreAdapter<
    typeof OWNER
  >;

  beforeEach(async () => {
    workspace = await mkdtemp(join(tmpdir(), "progress-photo-store-"));
    root = join(workspace, "media");
    await mkdir(root);
    encryptedFilesystemClientMediaStoreAdapter =
      new EncryptedFilesystemClientMediaStoreAdapter(
        { root, key: randomBytes(32), keyId: KEY_ID },
        progressPhotoStorageKey,
      );
  });

  afterEach(async () => {
    await rm(workspace, { recursive: true, force: true });
  });

  it("opens the bytes it stored under the owner's layout and the configured key id", async () => {
    // arrange
    // act
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );
    const opened =
      await encryptedFilesystemClientMediaStoreAdapter.open(reference);

    // assert
    expect(reference).toEqual({
      storageKey: "client-1/entry-1/photo-1.bin",
      keyId: KEY_ID,
    });
    expect(opened).toEqual(PHOTO);
  });

  it("writes the photo encrypted, never as its plaintext", async () => {
    // arrange
    // act
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );

    // assert
    const written = await readFile(join(root, reference.storageKey));
    expect(written).toHaveLength(IV_BYTES + PHOTO.length + TAG_BYTES);
    expect(written.includes(Buffer.from(PHOTO))).toBe(false);
  });

  it("refuses a photo whose ciphertext was tampered with", async () => {
    // arrange
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );
    const path = join(root, reference.storageKey);
    const written = await readFile(path);
    written[IV_BYTES] ^= 0xff;
    await writeFile(path, written);

    // act
    const opening = encryptedFilesystemClientMediaStoreAdapter.open(reference);

    // assert
    await expect(opening).rejects.toThrow(
      "Client media failed its integrity check.",
    );
  });

  it("refuses a photo moved under another owner's storage key", async () => {
    // arrange
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );
    const otherOwnerKey = "client-2/entry-2/photo-2.bin";
    await mkdir(join(root, "client-2/entry-2"), { recursive: true });
    await writeFile(
      join(root, otherOwnerKey),
      await readFile(join(root, reference.storageKey)),
    );

    // act
    const opening = encryptedFilesystemClientMediaStoreAdapter.open({
      storageKey: otherOwnerKey,
      keyId: KEY_ID,
    });

    // assert
    await expect(opening).rejects.toThrow(
      "Client media failed its integrity check.",
    );
  });

  it("refuses a reference stored under a key id it is not configured with", async () => {
    // arrange
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );

    // act
    const opening = encryptedFilesystemClientMediaStoreAdapter.open({
      ...reference,
      keyId: "retired-0",
    });

    // assert
    await expect(opening).rejects.toThrow(
      "Client media key id retired-0 is not configured.",
    );
  });

  it("opens nothing for a reference with no file behind it", async () => {
    // arrange
    // act
    const opened = await encryptedFilesystemClientMediaStoreAdapter.open({
      storageKey: "client-1/entry-1/missing.bin",
      keyId: KEY_ID,
    });

    // assert
    expect(opened).toBeNull();
  });

  it.each(REFERENCES_LEAVING_THE_ROOT)(
    "refuses to open the reference %j that leaves the media root",
    async (key) => {
      // arrange
      const reference = { storageKey: key, keyId: KEY_ID };

      // act
      const opening =
        encryptedFilesystemClientMediaStoreAdapter.open(reference);

      // assert
      await expect(opening).rejects.toThrow("Invalid client media reference.");
    },
  );

  it.each(REFERENCES_LEAVING_THE_ROOT)(
    "refuses to delete the reference %j that leaves the media root",
    async (key) => {
      // arrange
      const reference = { storageKey: key, keyId: KEY_ID };

      // act
      const deleting =
        encryptedFilesystemClientMediaStoreAdapter.delete(reference);

      // assert
      await expect(deleting).rejects.toThrow("Invalid client media reference.");
    },
  );

  it("refuses to open a file linked from outside the media root", async () => {
    // arrange
    const outside = join(workspace, "outside.bin");
    await writeFile(outside, PHOTO);
    await mkdir(join(root, "client-1/entry-1"), { recursive: true });
    await symlink(outside, join(root, "client-1/entry-1/photo-1.bin"));

    // act
    const opening = encryptedFilesystemClientMediaStoreAdapter.open({
      storageKey: "client-1/entry-1/photo-1.bin",
      keyId: KEY_ID,
    });

    // assert
    await expect(opening).rejects.toThrow("Invalid client media reference.");
  });

  it("refuses to store through a client folder linked outside the media root", async () => {
    // arrange
    const outside = join(workspace, "outside");
    await mkdir(outside);
    await symlink(outside, join(root, "client-1"));

    // act
    const storing = encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );

    // assert
    await expect(storing).rejects.toThrow(
      "Client media location leaves the media root.",
    );
    await expect(readdir(outside)).resolves.toEqual([]);
  });

  it("refuses to delete through a client folder linked outside the media root", async () => {
    // arrange
    const outside = join(workspace, "outside");
    await mkdir(join(outside, "entry-1"), { recursive: true });
    await writeFile(join(outside, "entry-1/photo-1.bin"), PHOTO);
    await symlink(outside, join(root, "client-1"));

    // act
    const deleting = encryptedFilesystemClientMediaStoreAdapter.delete({
      storageKey: "client-1/entry-1/photo-1.bin",
      keyId: KEY_ID,
    });

    // assert
    await expect(deleting).rejects.toThrow("Invalid client media reference.");
    expect(await readFile(join(outside, "entry-1/photo-1.bin"))).toEqual(
      Buffer.from(PHOTO),
    );
  });

  it("refuses to overwrite a photo already stored for the owner", async () => {
    // arrange
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );

    // act
    const storing = encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      new Uint8Array([9]),
    );

    // assert
    await expect(storing).rejects.toThrow(
      "A client media file is already stored under this key.",
    );
    expect(
      await encryptedFilesystemClientMediaStoreAdapter.open(reference),
    ).toEqual(PHOTO);
  });

  it("deletes a stored photo and deletes again without failing", async () => {
    // arrange
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );

    // act
    await encryptedFilesystemClientMediaStoreAdapter.delete(reference);
    await encryptedFilesystemClientMediaStoreAdapter.delete(reference);

    // assert
    expect(
      await encryptedFilesystemClientMediaStoreAdapter.open(reference),
    ).toBeNull();
  });

  it("stores a client avatar under her avatar folder with the avatar layout it is given", async () => {
    // arrange
    const encryptedFilesystemClientMediaStoreAdapter =
      new EncryptedFilesystemClientMediaStoreAdapter(
        { root, key: randomBytes(32), keyId: KEY_ID },
        clientAvatarStorageKey,
      );

    // act
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      { clientId: "client-1", avatarId: "avatar-1" },
      PHOTO,
    );

    // assert
    expect(reference).toEqual({
      storageKey: "client-1/avatar/avatar-1.bin",
      keyId: KEY_ID,
    });
    expect(
      await encryptedFilesystemClientMediaStoreAdapter.open(reference),
    ).toEqual(PHOTO);
  });

  it("tells whether a stored file is still there", async () => {
    // arrange
    const reference = await encryptedFilesystemClientMediaStoreAdapter.store(
      OWNER,
      PHOTO,
    );
    const kept =
      await encryptedFilesystemClientMediaStoreAdapter.exists(reference);

    // act
    await rm(join(root, reference.storageKey));
    const deleted =
      await encryptedFilesystemClientMediaStoreAdapter.exists(reference);

    // assert
    expect([kept, deleted]).toEqual([true, false]);
  });

  it("lists the files of one folder kind stored before the moment, and nothing else", async () => {
    // arrange
    const moment = new Date("2026-12-10T12:00:00.000Z");
    const before = new Date("2026-12-10T11:00:00.000Z");
    const after = new Date("2026-12-10T13:00:00.000Z");
    const files = [
      { key: "client-1/check-in-forms/old.bin", at: before },
      { key: "client-2/check-in-forms/old.bin", at: before },
      { key: "client-1/check-in-forms/new.bin", at: after },
      { key: "client-1/avatar/old.bin", at: before },
      { key: "client-1/entry-1/old.bin", at: before },
    ];
    for (const file of files) {
      await mkdir(join(root, file.key, ".."), { recursive: true });
      await writeFile(join(root, file.key), "sealed");
      await utimes(join(root, file.key), file.at, file.at);
    }

    // act
    const listed =
      await encryptedFilesystemClientMediaStoreAdapter.listStoredBefore({
        folder: "check-in-forms",
        moment,
      });

    // assert
    expect(listed.map((reference) => reference.storageKey).sort()).toEqual([
      "client-1/check-in-forms/old.bin",
      "client-2/check-in-forms/old.bin",
    ]);
    expect(listed.every((reference) => reference.keyId === KEY_ID)).toBe(true);
  });

  it("lists nothing when no client has stored a file yet", async () => {
    // arrange
    const moment = new Date("2026-12-10T12:00:00.000Z");

    // act
    const listed =
      await encryptedFilesystemClientMediaStoreAdapter.listStoredBefore({
        folder: "check-in-forms",
        moment,
      });

    // assert
    expect(listed).toEqual([]);
  });
});
