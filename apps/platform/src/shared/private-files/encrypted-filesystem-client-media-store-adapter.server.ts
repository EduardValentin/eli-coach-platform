import { lstat, readdir, rm } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";

import {
  type ClientMediaReference,
  MEDIA_ALREADY_STORED_MESSAGE,
} from "./client-media-reference.server";
import {
  readThenClose,
  writeNewFile,
} from "~/shared/private-files/filesystem/media-files.server";
import {
  createConfinedFolders,
  directoryPlacement,
  findConfinedFile,
  hasErrorCode,
  isPathWithinRoot,
  openConfinedFile,
} from "~/shared/private-files/filesystem/media-root-confinement.server";
import {
  sealClientMedia,
  unsealClientMedia,
} from "~/shared/private-files/filesystem/client-media-cipher.server";

const INVALID_REFERENCE_MESSAGE = "Invalid client media reference.";
const LOCATION_LEAVES_ROOT_MESSAGE =
  "Client media location leaves the media root.";

type StoredBeforeListing = { folder: string; moment: Date };

export type EncryptedFilesystemSettings = {
  root: string;
  key: Buffer;
  keyId: string;
};

export class EncryptedFilesystemClientMediaStoreAdapter<Owner> {
  private readonly root: string;
  private readonly key: Buffer;
  private readonly keyId: string;

  constructor(
    settings: EncryptedFilesystemSettings,
    private readonly storageKeyOf: (owner: Owner) => string,
  ) {
    this.root = resolve(settings.root);
    this.key = settings.key;
    this.keyId = settings.keyId;
  }

  async store(owner: Owner, bytes: Uint8Array): Promise<ClientMediaReference> {
    const storageKey = this.storageKeyOf(owner);

    if (
      (await createConfinedFolders(this.root, dirname(storageKey))) !==
      "within-root"
    ) {
      throw new Error(LOCATION_LEAVES_ROOT_MESSAGE);
    }

    const writing = await writeNewFile(
      resolve(this.root, storageKey),
      sealClientMedia({ key: this.key, storageKey, media: bytes }),
    );

    if (writing === "already-exists") {
      throw new Error(MEDIA_ALREADY_STORED_MESSAGE);
    }

    return { storageKey, keyId: this.keyId };
  }

  async open(reference: ClientMediaReference): Promise<Uint8Array | null> {
    if (reference.keyId !== this.keyId) {
      throw new Error(
        `Client media key id ${reference.keyId} is not configured.`,
      );
    }

    const opening = await openConfinedFile(
      this.root,
      this.referencedPath(reference.storageKey),
    );

    if (opening.kind === "missing") {
      return null;
    }

    if (opening.kind === "outside-root") {
      throw new Error(INVALID_REFERENCE_MESSAGE);
    }

    return unsealClientMedia({
      key: this.key,
      storageKey: reference.storageKey,
      sealed: await readThenClose(opening.file),
    });
  }

  async delete(reference: ClientMediaReference): Promise<void> {
    const path = this.referencedPath(reference.storageKey);
    const placement = await directoryPlacement(this.root, dirname(path));

    if (placement === "missing") {
      return;
    }

    if (placement === "outside-root") {
      throw new Error(INVALID_REFERENCE_MESSAGE);
    }

    await rm(path, { force: true });
  }

  async exists(reference: ClientMediaReference): Promise<boolean> {
    const finding = await findConfinedFile(
      this.root,
      this.referencedPath(reference.storageKey),
    );

    if (finding.kind === "outside-root") {
      throw new Error(INVALID_REFERENCE_MESSAGE);
    }

    return finding.kind === "found";
  }

  /** Files under `<client>/<folder>/` last written before the moment; links are not followed. */
  async listStoredBefore(
    listing: StoredBeforeListing,
  ): Promise<ClientMediaReference[]> {
    const clients = await this.entriesOf(this.root, "directory");
    const references: ClientMediaReference[] = [];

    for (const client of clients) {
      references.push(...(await this.storedBeforeIn(client, listing)));
    }

    return references;
  }

  private async storedBeforeIn(
    client: string,
    listing: StoredBeforeListing,
  ): Promise<ClientMediaReference[]> {
    const folder = `${client}/${listing.folder}`;
    const names = await this.entriesOf(resolve(this.root, folder), "file");
    const references: ClientMediaReference[] = [];

    for (const name of names) {
      const storageKey = `${folder}/${name}`;
      const written = await lstat(resolve(this.root, storageKey)).catch(
        () => null,
      );
      if (written !== null && written.mtime < listing.moment) {
        references.push({ storageKey, keyId: this.keyId });
      }
    }

    return references;
  }

  private async entriesOf(
    directory: string,
    kind: "directory" | "file",
  ): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true }).catch(
      (error: unknown) => {
        if (hasErrorCode(error, "ENOENT")) return [];
        throw error;
      },
    );

    return entries
      .filter((entry) =>
        kind === "directory" ? entry.isDirectory() : entry.isFile(),
      )
      .map((entry) => entry.name);
  }

  private referencedPath(storageKey: string): string {
    const path = resolve(this.root, storageKey);

    if (
      !storageKey.trim() ||
      isAbsolute(storageKey) ||
      !isPathWithinRoot(this.root, path)
    ) {
      throw new Error(INVALID_REFERENCE_MESSAGE);
    }

    return path;
  }
}
