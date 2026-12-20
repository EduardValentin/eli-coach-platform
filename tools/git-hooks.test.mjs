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
import { dirname, join } from "node:path";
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

function environmentWithoutGit() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
}

function git(repo, args) {
  execFileSync("git", args, { cwd: repo, env: environmentWithoutGit() });
}

function repoWith(stagedFiles, { nodeModules, deleted = [] }) {
  const repo = temporaryDirectory();
  git(repo, ["init", "--quiet"]);
  for (const file of [...deleted, ...stagedFiles]) {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), "content\n");
  }
  if (deleted.length > 0) {
    git(repo, ["add", ...deleted]);
    git(repo, [
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "--quiet",
      "-m",
      "seed",
    ]);
    git(repo, ["rm", "--quiet", ...deleted]);
  }
  if (stagedFiles.length > 0) {
    git(repo, ["add", ...stagedFiles]);
  }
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

describe("the test repository helper", () => {
  it("ignores git variables inherited from the running process", () => {
    // arrange
    const inherited = {
      GIT_DIR: "/nonexistent/git-dir",
      GIT_INDEX_FILE: "/nonexistent/index",
    };
    const previous = Object.fromEntries(
      Object.keys(inherited).map((name) => [name, process.env[name]]),
    );
    Object.assign(process.env, inherited);

    try {
      // act
      const repo = repoWith(["a.ts"], { nodeModules: false });

      // assert
      const staged = execFileSync("git", ["diff", "--cached", "--name-only"], {
        cwd: repo,
        encoding: "utf8",
        env: environmentWithoutGit(),
      });
      expect(staged.trim()).toBe("a.ts");
    } finally {
      for (const [name, value] of Object.entries(previous)) {
        if (value === undefined) {
          delete process.env[name];
        } else {
          process.env[name] = value;
        }
      }
    }
  });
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

  it("passes a commit with nothing staged", () => {
    // arrange
    const repo = repoWith([], { nodeModules: false });

    // act
    const result = runHook(repo, []);

    // assert
    expect(result.status).toBe(0);
  });

  it("only typechecks a commit that only deletes a TypeScript file", () => {
    // arrange
    const repo = repoWith([], { nodeModules: true, deleted: ["apps/a.ts"] });
    const pnpm = fakePnpm(0);

    // act
    const result = runHook(repo, [pnpm.dir]);

    // assert
    expect(result.status).toBe(0);
    expect(readFileSync(pnpm.calls, "utf8").trim()).toBe("typecheck");
  });

  it("passes the typecheck status on", () => {
    // arrange
    const repo = repoWith([], { nodeModules: true, deleted: ["apps/a.ts"] });
    const pnpm = fakePnpm(3);

    // act
    const result = runHook(repo, [pnpm.dir]);

    // assert
    expect(result.status).toBe(3);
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

  it("names pnpm first when pnpm and node_modules are both missing", () => {
    // arrange
    const repo = repoWith(["a.ts"], { nodeModules: false });

    // act
    const result = runHook(repo, []);

    // assert
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("pnpm is not on PATH");
    expect(result.stderr).not.toContain("pnpm install");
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

  it("lints and format-checks only the staged files, then typechecks", () => {
    // arrange
    const repo = repoWith(["apps/a.ts", "tools/b.mjs", "notes.md"], {
      nodeModules: true,
    });
    writeFileSync(join(repo, "apps/unstaged.ts"), "content\n");
    const pnpm = fakePnpm(0);

    // act
    const result = runHook(repo, [pnpm.dir]);

    // assert
    expect(result.status).toBe(0);
    expect(readFileSync(pnpm.calls, "utf8").trim().split("\n")).toEqual([
      "exec eslint apps/a.ts",
      "exec prettier --check --ignore-unknown apps/a.ts notes.md tools/b.mjs",
      "typecheck",
    ]);
  });

  it("stops at the first failing step", () => {
    // arrange
    const repo = repoWith(["apps/a.ts"], { nodeModules: true });
    const pnpm = fakePnpm(3);

    // act
    const result = runHook(repo, [pnpm.dir]);

    // assert
    expect(result.status).toBe(1);
    expect(readFileSync(pnpm.calls, "utf8").trim()).toBe(
      "exec eslint apps/a.ts",
    );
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
