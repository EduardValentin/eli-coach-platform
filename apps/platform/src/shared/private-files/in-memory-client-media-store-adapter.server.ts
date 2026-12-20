import {
  type ClientMediaReference,
  MEDIA_ALREADY_STORED_MESSAGE,
} from "./client-media-reference.server";

const MEMORY_KEY_ID = "memory";

export class InMemoryClientMediaStoreAdapter<Owner> {
  private readonly files = new Map<
    string,
    { bytes: Uint8Array; storedAt: Date }
  >();

  constructor(private readonly storageKeyOf: (owner: Owner) => string) {}

  async store(owner: Owner, bytes: Uint8Array): Promise<ClientMediaReference> {
    const storageKey = this.storageKeyOf(owner);

    if (this.files.has(storageKey)) {
      throw new Error(MEDIA_ALREADY_STORED_MESSAGE);
    }

    this.files.set(storageKey, {
      bytes: Uint8Array.from(bytes),
      storedAt: new Date(),
    });

    return { storageKey, keyId: MEMORY_KEY_ID };
  }

  async open(reference: ClientMediaReference): Promise<Uint8Array | null> {
    const file = this.files.get(reference.storageKey);

    return file ? Uint8Array.from(file.bytes) : null;
  }

  async exists(reference: ClientMediaReference): Promise<boolean> {
    return this.files.has(reference.storageKey);
  }

  async listStoredBefore(listing: {
    folder: string;
    moment: Date;
  }): Promise<ClientMediaReference[]> {
    return [...this.files.entries()]
      .filter(
        ([storageKey, file]) =>
          storageKey.split("/")[1] === listing.folder &&
          file.storedAt < listing.moment,
      )
      .map(([storageKey]) => ({ storageKey, keyId: MEMORY_KEY_ID }));
  }

  async delete(reference: ClientMediaReference): Promise<void> {
    this.files.delete(reference.storageKey);
  }
}
