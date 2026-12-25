import { resolve } from "node:path";

import { requireEnv } from "./env";
import { e2eDirectory } from "./repo-paths";
import { runDatabaseName } from "./suite-database-names";

export type WorkerSlot = {
  index: number;
  appPort: number;
  appUrl: string;
  databaseName: string;
  storageRoot: string;
  serverClockFile: string;
  coachNotificationEmail: string;
};

const SLOT_STORAGE_FOLDERS = {
  storeAssets: "store-assets",
  clientMedia: "client-media",
  clientResources: "client-resources",
  exerciseVideos: "exercise-videos",
  recipePhotos: "recipe-photos",
} as const;

type SlotStorageFolder = keyof typeof SLOT_STORAGE_FOLDERS;

export type SlotStorageFolders = Record<SlotStorageFolder, string>;

export function runDirectoryOf(runId: string): string {
  return resolve(e2eDirectory, ".runtime/runs", runId);
}

export function resultsDirectoryOf(runId: string): string {
  return resolve(e2eDirectory, "test-results", runId);
}

// Shared by the checkout's runs, so that --last-failed finds the previous one.
export const lastRunFile = resolve(e2eDirectory, "test-results/.last-run.json");

export function reportDirectoryOf(runId: string): string {
  return resolve(e2eDirectory, "playwright-report", runId);
}

export function workerSlots(): WorkerSlot[] {
  const appPorts = process.env.E2E_APP_PORTS;

  if (!appPorts) {
    return [];
  }

  const runId = requireEnv("E2E_RUN_ID");
  const runDirectory = runDirectoryOf(runId);

  return appPorts.split(",").map((port, index) => ({
    index,
    appPort: Number(port),
    appUrl: `http://localhost:${port}`,
    databaseName: runDatabaseName(runId, index),
    storageRoot: resolve(runDirectory, `storage/slot-${index}`),
    serverClockFile: resolve(runDirectory, `server-clock/slot-${index}`),
    coachNotificationEmail: `coach-notifications-${index}@e2e.invalid`,
  }));
}

export function workerSlotOf(index: number): WorkerSlot {
  const slot = workerSlots()[index];

  if (!slot) {
    throw new Error(`Worker slot ${index} is not part of this run.`);
  }

  return slot;
}

export function templateDatabaseName(): string {
  return requireEnv("E2E_TEMPLATE_DATABASE");
}

export function storageFoldersOf(slot: WorkerSlot): SlotStorageFolders {
  return Object.fromEntries(
    Object.entries(SLOT_STORAGE_FOLDERS).map(([key, folder]) => [
      key,
      resolve(slot.storageRoot, folder),
    ]),
  ) as SlotStorageFolders;
}
