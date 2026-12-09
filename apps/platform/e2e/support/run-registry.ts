import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";

import { e2eDirectory } from "./repo-paths";

const runtimeDirectory = resolve(e2eDirectory, ".runtime");
const REGISTRY_FILE_SUFFIX = ".log";

export type RunRegistry = {
  fileName(scope: string): string;
  filePath(scope: string): string;
  read(scope: string): string[];
  record(entry: string, scope: string): void;
  recordedScopes(): string[];
  remove(scope: string): void;
};

export function runRegistry(filePrefix: string): RunRegistry {
  const fileName = (scope: string) =>
    `${filePrefix}${scope}${REGISTRY_FILE_SUFFIX}`;
  const filePath = (scope: string) =>
    resolve(runtimeDirectory, fileName(scope));

  return {
    fileName,
    filePath,
    read(scope) {
      const path = filePath(scope);

      if (!existsSync(path)) {
        return [];
      }

      return readFileSync(path, "utf8")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
    },
    record(entry, scope) {
      mkdirSync(runtimeDirectory, { recursive: true });
      appendFileSync(filePath(scope), `${entry}\n`);
    },
    recordedScopes() {
      if (!existsSync(runtimeDirectory)) {
        return [];
      }

      return readdirSync(runtimeDirectory)
        .filter(
          (name) =>
            name.startsWith(filePrefix) && name.endsWith(REGISTRY_FILE_SUFFIX),
        )
        .map((name) =>
          name.slice(filePrefix.length, -REGISTRY_FILE_SUFFIX.length),
        );
    },
    remove(scope) {
      const path = filePath(scope);

      if (existsSync(path)) {
        rmSync(path);
      }
    },
  };
}
