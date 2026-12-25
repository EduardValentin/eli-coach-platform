import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const OLD_FOLDER_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function foldersIn(parent: string): string[] {
  if (!existsSync(parent)) {
    return [];
  }

  return readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(parent, entry.name));
}

export function removeOldFolders(
  parents: readonly string[],
  now: Date,
): string[] {
  const isOld = (folder: string): boolean => {
    // A run starting at the same moment may already have removed it.
    const lastChange = statSync(folder, { throwIfNoEntry: false })?.mtimeMs;

    return (
      lastChange !== undefined && now.getTime() - lastChange > OLD_FOLDER_AGE_MS
    );
  };
  const oldFolders = parents.flatMap(foldersIn).filter(isOld);

  for (const folder of oldFolders) {
    rmSync(folder, { force: true, recursive: true });
  }

  return oldFolders;
}
