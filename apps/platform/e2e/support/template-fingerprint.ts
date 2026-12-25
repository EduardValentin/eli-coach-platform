import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const TEMPLATE_FILES = [
  "sql/bootstrap.sql",
  "scripts/docker-init-bootstrap.sh",
  "scripts/build-e2e-template.sh",
  "apply-seeds.ts",
  "drizzle.config.ts",
];

const TEMPLATE_FOLDERS = ["drizzle", "seeds"];

const FINGERPRINT_LENGTH = 12;

function filesUnder(databaseDirectory: string, folder: string): string[] {
  return readdirSync(join(databaseDirectory, folder), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(databaseDirectory, join(entry.parentPath, entry.name)),
    );
}

export function templateFingerprint(platformDirectory: string): string {
  const databaseDirectory = resolve(platformDirectory, "db");
  const paths = [
    ...TEMPLATE_FILES,
    ...TEMPLATE_FOLDERS.flatMap((folder) =>
      filesUnder(databaseDirectory, folder),
    ),
  ].sort();
  const hash = createHash("sha256");

  for (const path of paths) {
    const content = readFileSync(join(databaseDirectory, path));
    // The length keeps one file's content from reading as the next one's path.
    hash.update(`${path}\0${content.length}\0`).update(content);
  }

  return hash.digest("hex").slice(0, FINGERPRINT_LENGTH);
}
