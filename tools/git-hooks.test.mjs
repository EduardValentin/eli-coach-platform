import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const HOOK = join(ROOT, "tools/git-hooks/pre-commit");

const createdDirectories = [];

function temporaryDirectory() {
  const directory = mkdtempSync(join(tmpdir(), "git-hooks-test-"));
  createdDirectories.push(directory);

  return directory;
}

function repoWith(stagedFiles, { nodeModules }) {
  const repo = temporaryDirectory();
  execFileSync("git", ["init", "--quiet"], { cwd: repo });
  for (const file of stagedFiles) {
    writeFileSync(join(repo, file), "content\n");
  }
  execFileSync("git", ["add", ...stagedFiles], { cwd: repo });
  if (nodeModules) {
    mkdirSync(join(repo, "node_modules"));
  }

  return repo;
}

function fakePnpm(exitCode) {
  const dir = temporaryDirectory();
  const calls = join(dir, "calls");
  const script = join(dir, "pnpm");
  writeFileSync(
    script,
    `#!/bin/sh\necho "$@" >> "${calls}"\nexit ${exitCode}\n`,
  );
  chmodSync(script, 0o755);

  return { dir, calls };
}

function runHook(repo, pathDirs) {
  const result = spawnSync("sh", [HOOK], {
    cwd: repo,
    encoding: "utf8",
    env: { PATH: [...pathDirs, "/usr/bin", "/bin"].join(":") },
  });

  return { status: result.status, stderr: result.stderr };
}

afterEach(() => {
  for (const directory of createdDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("the pre-commit hook", () => {
  it("is executable", () => {
    // assert
    expect(statSync(HOOK).mode & 0o111).not.toBe(0);
  });

  it("skips a commit that stages only Markdown", () => {
    // arrange
    const repo = repoWith(["notes.md"], { nodeModules: false });

    // act
    const result = runHook(repo, []);

    // assert
    expect(result.status).toBe(0);
  });

  it("explains a missing pnpm", () => {
    // arrange
    const repo = repoWith(["a.ts"], { nodeModules: true });

    // act
    const result = runHook(repo, []);

    // assert
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pnpm is not on PATH");
  });

  it("explains a missing install", () => {
    // arrange
    const repo = repoWith(["a.ts"], { nodeModules: false });
    const pnpm = fakePnpm(0);

    // act
    const result = runHook(repo, [pnpm.dir]);

    // assert
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("run pnpm install first");
    expect(existsSync(pnpm.calls)).toBe(false);
  });

  it("runs the static check and passes its status on", () => {
    // arrange
    const repo = repoWith(["a.ts", "notes.md"], { nodeModules: true });
    const pnpm = fakePnpm(3);

    // act
    const result = runHook(repo, [pnpm.dir]);

    // assert
    expect(result.status).toBe(3);
    expect(readFileSync(pnpm.calls, "utf8").trim()).toBe("check:static");
  });
});

describe("install", () => {
  it("points git at the tracked hooks", () => {
    // arrange
    const manifest = JSON.parse(
      readFileSync(join(ROOT, "package.json"), "utf8"),
    );

    // act
    const { prepare } = manifest.scripts;

    // assert
    expect(prepare).toBe("git config core.hooksPath tools/git-hooks || true");
  });
});
