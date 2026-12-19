import {
  EncryptedFilesystemClientMediaStoreAdapter,
  type EncryptedFilesystemSettings,
} from "./encrypted-filesystem-client-media-store-adapter.server";
import { isReadyMediaRoot } from "~/shared/private-files/filesystem/media-root.server";
import { InMemoryClientMediaStoreAdapter } from "./in-memory-client-media-store-adapter.server";

export type ClientMediaStoreConfig = {
  CLIENT_MEDIA_PROVIDER: "memory" | "filesystem";
  CLIENT_MEDIA_ROOT?: string;
  CLIENT_MEDIA_KEY?: string;
  CLIENT_MEDIA_KEY_ID?: string;
};

type FilesystemSettingName =
  "CLIENT_MEDIA_ROOT" | "CLIENT_MEDIA_KEY" | "CLIENT_MEDIA_KEY_ID";

export function createClientMediaStore<Owner>(
  config: ClientMediaStoreConfig,
  storageKeyOf: (owner: Owner) => string,
):
  | EncryptedFilesystemClientMediaStoreAdapter<Owner>
  | InMemoryClientMediaStoreAdapter<Owner> {
  if (config.CLIENT_MEDIA_PROVIDER === "memory") {
    return new InMemoryClientMediaStoreAdapter(storageKeyOf);
  }

  const settings = filesystemSettings(config);

  if (!isReadyMediaRoot(settings.root)) {
    throw new Error("Client media root is not ready.");
  }

  return new EncryptedFilesystemClientMediaStoreAdapter(settings, storageKeyOf);
}

function filesystemSettings(
  config: ClientMediaStoreConfig,
): EncryptedFilesystemSettings {
  return {
    root: requiredSetting(config, "CLIENT_MEDIA_ROOT"),
    key: Buffer.from(requiredSetting(config, "CLIENT_MEDIA_KEY"), "base64"),
    keyId: requiredSetting(config, "CLIENT_MEDIA_KEY_ID"),
  };
}

function requiredSetting(
  config: ClientMediaStoreConfig,
  name: FilesystemSettingName,
): string {
  const value = config[name];

  if (value === undefined) {
    throw new Error(`Filesystem client media requires ${name}.`);
  }

  return value;
}
