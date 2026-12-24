import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { templateFingerprint } from "./template-fingerprint";

const DATABASE_FILES = [
  "sql/bootstrap.sql",
  "scripts/docker-init-bootstrap.sh",
  "scripts/build-e2e-template.sh",
  "drizzle/0000_a.sql",
  "drizzle/meta/_journal.json",
  "seeds/a.sql",
  "apply-seeds.ts",
  "drizzle.config.ts",
];

const temporaryDirectories: string[] = [];

function emptyDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "template-fingerprint-"));
  temporaryDirectories.push(directory);

  return directory;
}

function writeDatabaseFile(
  platformDirectory: string,
  path: string,
  content: string,
): void {
  const file = join(platformDirectory, "db", path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function platformDirectory(): string {
  const directory = emptyDirectory();

  for (const path of DATABASE_FILES) {
    writeDatabaseFile(directory, path, `content of ${path}`);
  }

  return directory;
}

function copyOf(directory: string): string {
  const copy = emptyDirectory();
  cpSync(directory, copy, { recursive: true });

  return copy;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("templateFingerprint", () => {
  it("is twelve hex characters", () => {
    // act
    const fingerprint = templateFingerprint(platformDirectory());

    // assert
    expect(fingerprint).toMatch(/^[0-9a-f]{12}$/);
  });

  it("is the same for the same content elsewhere", () => {
    // arrange
    const directory = platformDirectory();

    // act
    const copied = templateFingerprint(copyOf(directory));

    // assert
    expect(copied).toBe(templateFingerprint(directory));
  });

  it.each([
    {
      change: "editing a migration",
      apply: (directory: string) =>
        writeDatabaseFile(directory, "drizzle/0000_a.sql", "edited"),
    },
    {
      change: "adding a migration",
      apply: (directory: string) =>
        writeDatabaseFile(directory, "drizzle/0001_b.sql", "added"),
    },
    {
      change: "editing a seed",
      apply: (directory: string) =>
        writeDatabaseFile(directory, "seeds/a.sql", "edited"),
    },
    {
      change: "renaming a seed",
      apply: (directory: string) =>
        renameSync(
          join(directory, "db/seeds/a.sql"),
          join(directory, "db/seeds/b.sql"),
        ),
    },
    {
      change: "editing the bootstrap SQL",
      apply: (directory: string) =>
        writeDatabaseFile(directory, "sql/bootstrap.sql", "edited"),
    },
    {
      change: "editing the seed runner",
      apply: (directory: string) =>
        writeDatabaseFile(directory, "apply-seeds.ts", "edited"),
    },
  ])("changes after $change", ({ apply }) => {
    // arrange
    const directory = platformDirectory();
    const before = templateFingerprint(directory);

    // act
    apply(directory);

    // assert
    expect(templateFingerprint(directory)).not.toBe(before);
  });

  it("ignores a script that does not build the template", () => {
    // arrange
    const directory = platformDirectory();
    const before = templateFingerprint(directory);

    // act
    writeDatabaseFile(directory, "scripts/setup-local.sh", "added");

    // assert
    expect(templateFingerprint(directory)).toBe(before);
  });

  it("names a missing file that builds the template", () => {
    // arrange
    const directory = platformDirectory();
    const missing = join(directory, "db/sql/bootstrap.sql");

    // act
    rmSync(missing);

    // assert
    expect(() => templateFingerprint(directory)).toThrow(missing);
  });
});
