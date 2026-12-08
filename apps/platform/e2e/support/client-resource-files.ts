import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { test } from "@playwright/test";

import { storageFolderOf, workerSlotOf } from "./worker-slots";

export function storedResourceIdsOf(clientId: string): string[] {
  const clientDirectory = resolve(
    storageFolderOf(workerSlotOf(test.info().parallelIndex), "clientResources"),
    clientId,
  );

  if (!existsSync(clientDirectory)) return [];

  return readdirSync(clientDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}
