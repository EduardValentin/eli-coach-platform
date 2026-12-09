import { resolve } from "node:path";

import { e2eDirectory } from "./repo-paths";

export type WorkerSlot = {
  index: number;
  appPort: number;
  appUrl: string;
  databaseName: string;
  storageRoot: string;
  serverClockFile: string;
  coachNotificationEmail: string;
};

export const WORKER_SLOT_COUNT = 4;

const FIRST_APP_PORT = 3100;

const SLOT_STORAGE_FOLDERS = {
  storeAssets: "store-assets",
  clientMedia: "client-media",
  clientResources: "client-resources",
  exerciseVideos: "exercise-videos",
  recipePhotos: "recipe-photos",
} as const;

type SlotStorageFolder = keyof typeof SLOT_STORAGE_FOLDERS;

export type SlotStorageFolders = Record<SlotStorageFolder, string>;

const serverClockDirectory = resolve(e2eDirectory, ".runtime/server-clock");

export const suiteStorageDirectory = resolve(e2eDirectory, ".runtime/storage");

// knip imports playwright.config.ts without the repo root .env, so a missing
// DATABASE_NAME must not throw here; prepare-run.ts refuses to start without it.
function suiteDatabasePrefix(): string {
  return `${process.env.DATABASE_NAME ?? ""}_e2e_`;
}

export function workerSlotOf(index: number): WorkerSlot {
  const appPort = FIRST_APP_PORT + index;

  return {
    index,
    appPort,
    appUrl: `http://localhost:${appPort}`,
    databaseName: `${suiteDatabasePrefix()}${index}`,
    storageRoot: resolve(suiteStorageDirectory, `slot-${index}`),
    serverClockFile: resolve(serverClockDirectory, `slot-${index}`),
    coachNotificationEmail: `coach-notifications-${index}@e2e.invalid`,
  };
}

export function workerSlots(): WorkerSlot[] {
  return Array.from({ length: WORKER_SLOT_COUNT }, (_, index) =>
    workerSlotOf(index),
  );
}

export function templateDatabaseName(): string {
  return `${suiteDatabasePrefix()}template`;
}

export function storageFoldersOf(slot: WorkerSlot): SlotStorageFolders {
  return Object.fromEntries(
    Object.entries(SLOT_STORAGE_FOLDERS).map(([key, folder]) => [
      key,
      resolve(slot.storageRoot, folder),
    ]),
  ) as SlotStorageFolders;
}
